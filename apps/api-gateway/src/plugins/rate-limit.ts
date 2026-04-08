import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';
import { Redis } from 'ioredis';

const redis = new Redis(process.env['REDIS_URL'] ?? 'redis://localhost:6379', {
  lazyConnect: true,
  enableOfflineQueue: false,
});

async function rateLimitPlugin(app: FastifyInstance) {
  await app.register(rateLimit, {
    global: true,
    max: 100,
    timeWindow: '1 minute',
    redis,
    keyGenerator: (request) => {
      // Key on user_id if authenticated, else IP
      const user = request.jwtUser;
      return user ? `rl:${user.sub}:${request.routeOptions?.url}` : `rl:${request.ip}:${request.routeOptions?.url}`;
    },
    errorResponseBuilder: (request, context) => ({
      error: {
        code: 'RATE_LIMITED',
        message: `Rate limit exceeded. Retry after ${context.after}`,
        status: 429,
        trace_id: request.id,
      },
    }),
  });
}

export default fp(rateLimitPlugin, { name: 'rate-limit', dependencies: ['jwt-auth'] });
