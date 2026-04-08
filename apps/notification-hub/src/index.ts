import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import { notificationRoutes } from './routes/notifications.js';
import { INTERNAL_ERROR } from '@aggregator/types';

const port = parseInt(process.env['NOTIFICATION_HUB_PORT'] ?? '3005', 10);
const host = process.env['HOST'] ?? '0.0.0.0';

const app = Fastify({
  logger: {
    level: process.env['LOG_LEVEL'] ?? 'info',
    transport: process.env['NODE_ENV'] !== 'production'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
  },
  genReqId: () => crypto.randomUUID(),
});

await app.register(helmet);
await app.register(cors);
await app.register(notificationRoutes);

app.get('/health', async () => ({ status: 'ok', service: 'notification-hub' }));

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error });
  return reply.status(500).send({
    error: { code: INTERNAL_ERROR, message: 'Internal error', status: 500, trace_id: request.id },
  });
});

try {
  await app.listen({ port, host });
  app.log.info(`Notification hub listening on ${host}:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
