import type { FastifyInstance } from 'fastify';
import { prisma } from '@aggregator/database';
import { THREAD_NOT_FOUND, THREAD_FORBIDDEN } from '@aggregator/types';

export async function threadRoutes(app: FastifyInstance) {
  // GET /threads  — list threads for the current user
  app.get('/threads', async (request, reply) => {
    const userId = request.headers['x-user-id'] as string;
    const role = request.headers['x-user-role'] as string;

    if (!userId) {
      return reply.status(401).send({ error: { code: 'AUTH_UNAUTHORIZED', message: 'Unauthorized', status: 401, trace_id: request.id } });
    }

    const { status, page = 1, limit = 20 } = request.query as { status?: string; page?: number; limit?: number };

    const where = {
      ...(role === 'partner' ? { partner_id: userId } : { client_id: userId }),
      ...(status ? { status: status as never } : {}),
    };

    const [threads, total] = await Promise.all([
      prisma.thread.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { last_message_at: 'desc' },
        include: {
          _count: { select: { messages: { where: { delivery_status: 'sent' } } } },
        },
      }),
      prisma.thread.count({ where }),
    ]);

    return reply.send({
      data: threads,
      pagination: { total, page, limit, has_more: page * limit < total },
    });
  });

  // GET /threads/:id/messages  — paginated message history
  app.get('/threads/:id/messages', async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.headers['x-user-id'] as string;
    const { cursor, limit = 50 } = request.query as { cursor?: string; limit?: number };

    const thread = await prisma.thread.findFirst({
      where: { id, OR: [{ client_id: userId }, { partner_id: userId }] },
    });

    if (!thread) {
      return reply.status(404).send({
        error: { code: THREAD_NOT_FOUND, message: 'Thread not found', status: 404, trace_id: request.id },
      });
    }

    const messages = await prisma.message.findMany({
      where: {
        thread_id: id,
        ...(cursor ? { created_at: { lt: new Date(cursor) } } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: limit,
    });

    const reversed = messages.reverse();
    const nextCursor = messages.length === limit ? messages[0]?.created_at.toISOString() : undefined;

    return reply.send({
      data: reversed,
      pagination: { has_more: !!nextCursor, next_cursor: nextCursor },
    });
  });

  // POST /threads/:id/messages  — REST fallback for sending messages
  app.post('/threads/:id/messages', async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.headers['x-user-id'] as string;

    const thread = await prisma.thread.findFirst({
      where: { id, OR: [{ client_id: userId }, { partner_id: userId }] },
    });

    if (!thread) {
      return reply.status(404).send({
        error: { code: THREAD_NOT_FOUND, message: 'Thread not found', status: 404, trace_id: request.id },
      });
    }

    const { type, content } = request.body as { type: string; content: object };

    if (!['text', 'status_update'].includes(type)) {
      return reply.status(400).send({
        error: { code: 'MESSAGE_TYPE_NOT_SUPPORTED', message: 'Unsupported message type', status: 400, trace_id: request.id },
      });
    }

    const senderRole = thread.client_id === userId ? 'client' : 'partner';
    const message = await prisma.message.create({
      data: {
        thread_id: thread.id,
        tenant_id: thread.tenant_id,
        sender_id: userId,
        sender_role: senderRole,
        type: type as never,
        content,
        delivery_status: 'sent',
      },
    });

    await prisma.thread.update({ where: { id }, data: { last_message_at: new Date() } });

    return reply.status(201).send(message);
  });

  // POST /threads  — create a new thread
  app.post('/threads', async (request, reply) => {
    const userId = request.headers['x-user-id'] as string;
    const tenantId = request.headers['x-tenant-id'] as string;

    const { partner_id, service_id, type, title } = request.body as {
      partner_id: string;
      service_id?: string;
      type: string;
      title?: string;
    };

    const thread = await prisma.thread.create({
      data: {
        tenant_id: tenantId,
        type: type as never,
        status: type === 'order' ? 'pending' : 'open',
        client_id: userId,
        partner_id,
        service_id: service_id ?? null,
        title: title ?? null,
      },
    });

    return reply.status(201).send(thread);
  });
}
