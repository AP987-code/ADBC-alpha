import { createServer } from 'http';
import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import { threadRoutes } from './routes/threads.js';
import { createSocketServer } from './socket/server.js';
import { INTERNAL_ERROR } from '@aggregator/types';

const port = parseInt(process.env['MESSAGING_SERVICE_PORT'] ?? '3002', 10);
const host = process.env['HOST'] ?? '0.0.0.0';

const app = Fastify({
  logger: {
    level: process.env['LOG_LEVEL'] ?? 'info',
    transport: process.env['NODE_ENV'] !== 'production'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
  },
  genReqId: () => crypto.randomUUID(),
  serverFactory: (handler) => {
    const httpServer = createServer(handler);
    // Attach Socket.io to the same HTTP server
    createSocketServer(httpServer);
    return httpServer;
  },
});

await app.register(helmet);
await app.register(cors);
await app.register(threadRoutes);

app.get('/health', async () => ({ status: 'ok', service: 'messaging-service' }));

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error });
  return reply.status(500).send({
    error: { code: INTERNAL_ERROR, message: 'Internal error', status: 500, trace_id: request.id },
  });
});

try {
  await app.listen({ port, host });
  app.log.info(`Messaging service listening on ${host}:${port} (HTTP + WebSocket)`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
