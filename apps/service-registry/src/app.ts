import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { registryRoutes } from './routes/registry.js';
import { INTERNAL_ERROR } from '@aggregator/types';

export async function buildApp() {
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

  await app.register(swagger, {
    openapi: { info: { title: 'Service Registry', version: '1.0.0' } },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  await app.register(registryRoutes, { prefix: '/registry' });

  app.get('/health', async () => ({ status: 'ok', service: 'service-registry' }));

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error });
    return reply.status(500).send({
      error: { code: INTERNAL_ERROR, message: 'Internal error', status: 500, trace_id: request.id },
    });
  });

  return app;
}
