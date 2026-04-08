import type { FastifyInstance } from 'fastify';
import { prisma } from '@aggregator/database';
import { sendPushToTokens } from '../lib/fcm.js';

export async function notificationRoutes(app: FastifyInstance) {
  // POST /notifications/tokens  — register device token
  app.post(
    '/notifications/tokens',
    {
      schema: {
        body: {
          type: 'object',
          required: ['token', 'platform'],
          properties: {
            token: { type: 'string' },
            platform: { type: 'string', enum: ['ios', 'android', 'web'] },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.headers['x-user-id'] as string;
      const { token, platform } = request.body as { token: string; platform: string };

      await prisma.deviceToken.upsert({
        where: { token },
        update: { is_active: true, updated_at: new Date() },
        create: { user_id: userId, token, platform: platform as never, is_active: true },
      });

      return reply.status(204).send();
    },
  );

  // DELETE /notifications/tokens/:token  — unregister device token
  app.delete(
    '/notifications/tokens/:token',
    {
      schema: {
        params: { type: 'object', required: ['token'], properties: { token: { type: 'string' } } },
      },
    },
    async (request, reply) => {
      const { token } = request.params as { token: string };
      await prisma.deviceToken.updateMany({ where: { token }, data: { is_active: false } });
      return reply.status(204).send();
    },
  );

  // POST /notifications/send  — internal endpoint called by workers
  app.post(
    '/notifications/send',
    {
      schema: {
        body: {
          type: 'object',
          required: ['user_id', 'title', 'body'],
          properties: {
            user_id: { type: 'string' },
            title: { type: 'string' },
            body: { type: 'string' },
            data: { type: 'object' },
            category: { type: 'string', enum: ['message', 'payment', 'order_status', 'system'] },
          },
        },
      },
    },
    async (request, reply) => {
      const { user_id, title, body, data, category = 'message' } = request.body as {
        user_id: string;
        title: string;
        body: string;
        data?: Record<string, string>;
        category?: string;
      };

      // Check notification preferences
      const pref = await prisma.userNotificationPref.findUnique({
        where: { user_id_category: { user_id, category: category as never } },
      });

      if (pref?.push_enabled === false) {
        return reply.status(204).send();
      }

      // Get active tokens
      const deviceTokens = await prisma.deviceToken.findMany({
        where: { user_id, is_active: true },
        select: { token: true },
      });

      if (deviceTokens.length === 0) {
        app.log.info({ user_id }, 'No active device tokens — skipping push');
        return reply.status(204).send();
      }

      const tokens = deviceTokens.map((d) => d.token);
      const result = await sendPushToTokens(tokens, { title, body, data });

      // Deactivate invalid tokens
      if (result.invalidTokens.length > 0) {
        await prisma.deviceToken.updateMany({
          where: { token: { in: result.invalidTokens } },
          data: { is_active: false },
        });
      }

      return reply.send({ sent: result.successCount, failed: result.failureCount });
    },
  );

  // GET /notifications/preferences  — get user notification preferences
  app.get('/notifications/preferences', async (request, reply) => {
    const userId = request.headers['x-user-id'] as string;
    const prefs = await prisma.userNotificationPref.findMany({ where: { user_id: userId } });
    return reply.send({ data: prefs });
  });

  // PUT /notifications/preferences/:category
  app.put(
    '/notifications/preferences/:category',
    {
      schema: {
        params: {
          type: 'object',
          required: ['category'],
          properties: { category: { type: 'string' } },
        },
        body: {
          type: 'object',
          properties: {
            push_enabled: { type: 'boolean' },
            email_enabled: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.headers['x-user-id'] as string;
      const { category } = request.params as { category: string };
      const { push_enabled, email_enabled } = request.body as { push_enabled?: boolean; email_enabled?: boolean };

      await prisma.userNotificationPref.upsert({
        where: { user_id_category: { user_id: userId, category: category as never } },
        update: {
          ...(push_enabled !== undefined && { push_enabled }),
          ...(email_enabled !== undefined && { email_enabled }),
        },
        create: {
          user_id: userId,
          category: category as never,
          push_enabled: push_enabled ?? true,
          email_enabled: email_enabled ?? false,
        },
      });

      return reply.status(204).send();
    },
  );
}
