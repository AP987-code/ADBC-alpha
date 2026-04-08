import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { prisma } from '@aggregator/database';
import { razorpay } from './razorpay.js';

const REDIS_URL = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
const bullRedis = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

export const escrowQueue = new Queue('escrow-release', { connection: bullRedis });

export const escrowWorker = new Worker(
  'escrow-release',
  async (job) => {
    const { transaction_id } = job.data as { transaction_id: string };

    const tx = await prisma.transaction.findUnique({ where: { id: transaction_id } });
    if (!tx) throw new Error(`Transaction ${transaction_id} not found`);
    if (tx.status !== 'in_escrow') {
      // Already released or disputed — skip
      return;
    }

    // Transfer to partner via Razorpay
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const transfer = await (razorpay.transfers.create as any)({
      account: tx.partner_id, // Razorpay account ID (stored in partner profile)
      amount: tx.partner_payout_paise,
      currency: tx.currency,
      source: `pay_${tx.razorpay_payment_id}`,
      on_hold: false,
      notes: { transaction_id: tx.id },
    }) as { id: string };

    await prisma.transaction.update({
      where: { id: transaction_id },
      data: {
        status: 'released',
        released_at: new Date(),
        metadata: { ...(tx.metadata as object), razorpay_transfer_id: transfer.id },
      },
    });

    // Notify messaging service to post system message
    await fetch(
      `${process.env['MESSAGING_SERVICE_URL'] ?? 'http://localhost:3002'}/threads/${tx.thread_id}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'system',
          'x-tenant-id': tx.tenant_id,
        },
        body: JSON.stringify({
          type: 'status_update',
          content: { event: 'payment_released', transaction_id: tx.id, amount_paise: tx.partner_payout_paise },
        }),
      },
    );
  },
  { connection: bullRedis },
);
