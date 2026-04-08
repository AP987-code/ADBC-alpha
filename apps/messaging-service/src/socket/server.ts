import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Server as HttpServer } from 'http';
import { jwtVerify } from 'jose';
import { prisma } from '@aggregator/database';
import { redis, redisPub, redisSub, setPresence, removePresence, checkWsRateLimit } from '../lib/redis.js';
import { pushNotificationQueue } from '../lib/workers.js';

const secret = new TextEncoder().encode(
  process.env['JWT_SECRET'] ?? 'change-me-to-a-256-bit-secret',
);

export function createSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: [
        process.env['PARTNER_DASHBOARD_URL'] ?? 'http://localhost:5173',
        process.env['CLIENT_WEB_URL'] ?? 'http://localhost:3006',
        process.env['CLIENT_MOBILE_URL'] ?? 'exp://localhost:8081',
      ],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Attach Redis adapter for multi-node fan-out
  io.adapter(createAdapter(redisPub, redisSub));

  // ── Auth middleware ───────────────────────────────────────────────────────
  io.use(async (socket, next) => {
    const token = socket.handshake.auth['token'] as string | undefined;
    if (!token) return next(new Error('AUTH_UNAUTHORIZED'));

    try {
      const { payload } = await jwtVerify(token, secret);
      socket.data['userId'] = payload['sub'];
      socket.data['tenantId'] = payload['tenant_id'];
      socket.data['role'] = payload['role'];
      next();
    } catch {
      next(new Error('AUTH_TOKEN_INVALID'));
    }
  });

  // ── Connection handler ────────────────────────────────────────────────────
  io.on('connection', async (socket) => {
    const userId = socket.data['userId'] as string;
    const role = socket.data['role'] as string;

    // Mark online
    await setPresence(userId);

    // Heartbeat — client sends ping every 30s to maintain presence
    socket.on('heartbeat', async () => {
      await setPresence(userId);
    });

    // Join thread rooms the user belongs to
    const threads = await prisma.thread.findMany({
      where: {
        OR: [{ client_id: userId }, { partner_id: userId }],
        status: { notIn: ['completed', 'cancelled', 'closed', 'resolved'] },
      },
      select: { id: true },
    });
    for (const t of threads) {
      await socket.join(`thread:${t.id}`);
    }

    // ── Send message ────────────────────────────────────────────────────
    socket.on('message:send', async (data: { thread_id: string; type: string; content: object }, ack) => {
      const allowed = await checkWsRateLimit(userId, role);
      if (!allowed) {
        socket.emit('error', { code: 'MESSAGE_RATE_LIMITED', message: 'Rate limit exceeded' });
        return;
      }

      // Validate thread access
      const thread = await prisma.thread.findFirst({
        where: {
          id: data.thread_id,
          OR: [{ client_id: userId }, { partner_id: userId }],
        },
      });

      if (!thread) {
        socket.emit('error', { code: 'THREAD_NOT_FOUND', message: 'Thread not found or access denied' });
        return;
      }

      // Phase 1: only text and status_update
      if (!['text', 'status_update'].includes(data.type)) {
        socket.emit('error', { code: 'MESSAGE_TYPE_NOT_SUPPORTED', message: 'Message type not supported in Phase 1' });
        return;
      }

      const senderRole = thread.client_id === userId ? 'client' : 'partner';

      // Persist first
      const message = await prisma.message.create({
        data: {
          thread_id: thread.id,
          tenant_id: thread.tenant_id,
          sender_id: userId,
          sender_role: senderRole,
          type: data.type as never,
          content: data.content,
          delivery_status: 'sent',
        },
      });

      // Update thread last_message_at
      await prisma.thread.update({
        where: { id: thread.id },
        data: { last_message_at: new Date() },
      });

      // Fan-out to all nodes via Redis pub/sub
      await redisPub.publish(`thread:${thread.id}`, JSON.stringify({ ...message, created_at: message.created_at.toISOString() }));

      // Broadcast to room
      io.to(`thread:${thread.id}`).emit('message:new', { ...message, created_at: message.created_at.toISOString() });

      // Determine recipient for push notification
      const recipientId = thread.client_id === userId ? thread.partner_id : thread.client_id;
      const recipientOnline = await redis.zscore('presence:online', recipientId);

      if (!recipientOnline) {
        await pushNotificationQueue.add('push', {
          user_id: recipientId,
          notification: {
            title: 'New message',
            body: data.type === 'text' ? (data.content as { text: string }).text?.slice(0, 100) : 'You have a new update',
            data: { thread_id: thread.id, message_id: message.id },
          },
        });
      }

      if (ack) ack({ message_id: message.id, status: 'sent' });
    });

    // ── Delivery acknowledgement ────────────────────────────────────────
    socket.on('message:ack', async (data: { message_id: string; status: 'delivered' | 'read' }) => {
      await prisma.message.updateMany({
        where: { id: data.message_id, thread_id: { not: undefined } },
        data: { delivery_status: data.status },
      });
      // Notify sender
      io.to(`thread:${socket.data['currentThread'] as string}`).emit('message:status', {
        message_id: data.message_id,
        status: data.status,
      });
    });

    // ── Join specific thread room (when user opens a thread) ────────────
    socket.on('thread:join', async (data: { thread_id: string }) => {
      const thread = await prisma.thread.findFirst({
        where: { id: data.thread_id, OR: [{ client_id: userId }, { partner_id: userId }] },
      });
      if (thread) {
        await socket.join(`thread:${thread.id}`);
        socket.data['currentThread'] = thread.id;
      }
    });

    // ── Disconnect ──────────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      await removePresence(userId);
    });
  });

  return io;
}
