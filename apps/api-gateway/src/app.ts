import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import httpProxy from '@fastify/http-proxy';
import jwtAuth from './plugins/jwt-auth.js';
import rateLimitPlugin from './plugins/rate-limit.js';
import { SERVICES } from './config.js';
import { INTERNAL_ERROR } from '@aggregator/types';

export async function buildGateway() {
  const app = Fastify({
    logger: {
      level: process.env['LOG_LEVEL'] ?? 'info',
      transport:
        process.env['NODE_ENV'] !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
    genReqId: () => crypto.randomUUID(),
  });

  // ── Security plugins ──────────────────────────────────────────────────────
  await app.register(helmet);
  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  // ── Tenant injection hook ─────────────────────────────────────────────────
  // Injects X-Tenant-Id header so downstream services can trust it
  app.addHook('onSend', async (request, _reply, payload) => {
    if (request.jwtUser?.tenant_id) {
      // Already injected in onRequest; downstream reads X-Tenant-Id
    }
    return payload;
  });

  app.addHook('preHandler', async (request) => {
    if (request.jwtUser) {
      request.headers['x-user-id'] = request.jwtUser.sub;
      request.headers['x-tenant-id'] = request.jwtUser.tenant_id;
      request.headers['x-user-role'] = request.jwtUser.role;
    }
  });

  // ── Auth + rate limit plugins ─────────────────────────────────────────────
  await app.register(jwtAuth);
  await app.register(rateLimitPlugin);

  // ── Proxy routes ──────────────────────────────────────────────────────────
  // Auth service — public + protected auth routes
  await app.register(httpProxy, {
    upstream: SERVICES.auth,
    prefix: '/auth',
    rewritePrefix: '/auth',
    http2: false,
  });

  // Service registry
  await app.register(httpProxy, {
    upstream: SERVICES.registry,
    prefix: '/registry',
    rewritePrefix: '/registry',
  });

  // Messaging (REST fallback — WS is separate)
  await app.register(httpProxy, {
    upstream: SERVICES.messaging,
    prefix: '/threads',
    rewritePrefix: '/threads',
  });

  // Payment service
  await app.register(httpProxy, {
    upstream: SERVICES.payment,
    prefix: '/payments',
    rewritePrefix: '/payments',
  });

  // Notification hub
  await app.register(httpProxy, {
    upstream: SERVICES.notifications,
    prefix: '/notifications',
    rewritePrefix: '/notifications',
  });

  // ── Health check ──────────────────────────────────────────────────────────
  app.get('/health', async () => ({
    status: 'ok',
    service: 'api-gateway',
    upstreams: Object.keys(SERVICES),
  }));

  // ── Error handler ─────────────────────────────────────────────────────────
  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, 'Gateway error');
    return reply.status(500).send({
      error: {
        code: INTERNAL_ERROR,
        message: 'Gateway error',
        status: 500,
        trace_id: request.id,
      },
    });
  });

  return app;
}
