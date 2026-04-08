import type { FastifyInstance } from 'fastify';
import { prisma } from '@aggregator/database';
import {
  PAYMENT_ORDER_FAILED,
  PAYMENT_WEBHOOK_INVALID,
  PAYMENT_TRANSACTION_NOT_FOUND,
  PAYMENT_DISPUTE_ALREADY_RAISED,
} from '@aggregator/types';
import { razorpay, verifyWebhookSignature, computePlatformFee } from '../lib/razorpay.js';
import { escrowQueue } from '../lib/escrow-worker.js';

const ESCROW_HOLD_HOURS = parseInt(process.env['ESCROW_HOLD_HOURS'] ?? '48', 10);

export async function paymentRoutes(app: FastifyInstance) {
  // POST /payments/orders  — create Razorpay order
  app.post(
    '/payments/orders',
    {
      schema: {
        body: {
          type: 'object',
          required: ['thread_id', 'amount_paise', 'currency'],
          properties: {
            thread_id: { type: 'string' },
            amount_paise: { type: 'integer', minimum: 100 },
            currency: { type: 'string', default: 'INR' },
            description: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.headers['x-user-id'] as string;
      const tenantId = request.headers['x-tenant-id'] as string;
      const { thread_id, amount_paise, currency = 'INR' } = request.body as {
        thread_id: string;
        amount_paise: number;
        currency?: string;
      };

      const thread = await prisma.thread.findFirst({
        where: { id: thread_id, OR: [{ client_id: userId }, { partner_id: userId }] },
      });

      if (!thread) {
        return reply.status(404).send({
          error: { code: 'THREAD_NOT_FOUND', message: 'Thread not found', status: 404, trace_id: request.id },
        });
      }

      // Check partner plan for fee calculation
      const partnerTenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
      const isFreePlan = partnerTenant?.plan === 'free';
      const platformFee = computePlatformFee(amount_paise, isFreePlan);
      const partnerPayout = amount_paise - platformFee;

      let rzpOrder;
      try {
        rzpOrder = await razorpay.orders.create({
          amount: amount_paise,
          currency,
          notes: { thread_id, tenant_id: tenantId },
        });
      } catch (err) {
        request.log.error({ err }, 'Razorpay order creation failed');
        return reply.status(502).send({
          error: { code: PAYMENT_ORDER_FAILED, message: 'Failed to create payment order', status: 502, trace_id: request.id },
        });
      }

      const transaction = await prisma.transaction.create({
        data: {
          tenant_id: tenantId,
          thread_id,
          client_id: thread.client_id,
          partner_id: thread.partner_id,
          razorpay_order_id: rzpOrder.id,
          amount_paise,
          platform_fee_paise: platformFee,
          partner_payout_paise: partnerPayout,
          currency,
          status: 'created',
        },
      });

      return reply.status(201).send({
        transaction_id: transaction.id,
        razorpay_order_id: rzpOrder.id,
        razorpay_key_id: process.env['RAZORPAY_KEY_ID'],
        amount_paise,
        currency,
      });
    },
  );

  // POST /payments/webhook  — Razorpay webhook handler
  app.post(
    '/payments/webhook',
    { config: { rawBody: true } },
    async (request, reply) => {
      const signature = request.headers['x-razorpay-signature'] as string;
      const rawBody = (request as unknown as { rawBody?: string }).rawBody ?? JSON.stringify(request.body);

      if (!verifyWebhookSignature(rawBody as string, signature)) {
        return reply.status(400).send({
          error: { code: PAYMENT_WEBHOOK_INVALID, message: 'Invalid webhook signature', status: 400, trace_id: request.id },
        });
      }

      const event = request.body as { event: string; payload: { payment: { entity: { id: string; order_id: string } } } };

      if (event.event === 'payment.captured') {
        const payment = event.payload.payment.entity;
        const transaction = await prisma.transaction.findUnique({
          where: { razorpay_order_id: payment.order_id },
        });

        if (transaction && transaction.status === 'created') {
          const releaseAt = new Date(Date.now() + ESCROW_HOLD_HOURS * 60 * 60 * 1000);

          await prisma.transaction.update({
            where: { id: transaction.id },
            data: {
              status: 'in_escrow',
              razorpay_payment_id: payment.id,
              escrow_release_at: releaseAt,
            },
          });

          // Schedule escrow release
          await escrowQueue.add(
            'release',
            { transaction_id: transaction.id },
            { delay: ESCROW_HOLD_HOURS * 60 * 60 * 1000, jobId: `escrow:${transaction.id}` },
          );
        }
      }

      return reply.status(200).send({ received: true });
    },
  );

  // GET /payments/transactions  — list transactions
  app.get('/payments/transactions', async (request, reply) => {
    const userId = request.headers['x-user-id'] as string;
    const role = request.headers['x-user-role'] as string;
    const { status, page = 1, limit = 20 } = request.query as { status?: string; page?: number; limit?: number };

    const where = {
      ...(role === 'partner' ? { partner_id: userId } : { client_id: userId }),
      ...(status ? { status: status as never } : {}),
    };

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { created_at: 'desc' },
      }),
      prisma.transaction.count({ where }),
    ]);

    return reply.send({ data: transactions, pagination: { total, page, limit, has_more: page * limit < total } });
  });

  // POST /payments/transactions/:id/dispute  — raise dispute
  app.post(
    '/payments/transactions/:id/dispute',
    {
      schema: {
        params: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
        body: {
          type: 'object',
          required: ['reason'],
          properties: {
            reason: { type: 'string', minLength: 10 },
            evidence_urls: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = request.headers['x-user-id'] as string;
      const { reason, evidence_urls = [] } = request.body as { reason: string; evidence_urls?: string[] };

      const transaction = await prisma.transaction.findUnique({ where: { id } });
      if (!transaction) {
        return reply.status(404).send({
          error: { code: PAYMENT_TRANSACTION_NOT_FOUND, message: 'Transaction not found', status: 404, trace_id: request.id },
        });
      }

      if (transaction.client_id !== userId) {
        return reply.status(403).send({
          error: { code: 'AUTH_FORBIDDEN', message: 'Only the client can raise a dispute', status: 403, trace_id: request.id },
        });
      }

      const existing = await prisma.dispute.findUnique({ where: { transaction_id: id } });
      if (existing) {
        return reply.status(409).send({
          error: { code: PAYMENT_DISPUTE_ALREADY_RAISED, message: 'Dispute already exists', status: 409, trace_id: request.id },
        });
      }

      // Cancel escrow release job
      const job = await escrowQueue.getJob(`escrow:${id}`);
      if (job) await job.remove();

      await prisma.$transaction([
        prisma.transaction.update({ where: { id }, data: { status: 'disputed' } }),
        prisma.dispute.create({
          data: { transaction_id: id, tenant_id: transaction.tenant_id, raised_by: userId, reason, evidence_urls },
        }),
      ]);

      return reply.status(201).send({ message: 'Dispute raised. Ops team will review within 48 hours.' });
    },
  );
}
