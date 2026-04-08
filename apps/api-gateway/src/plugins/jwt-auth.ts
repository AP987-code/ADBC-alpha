import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import { jwtVerify } from 'jose';
import { PUBLIC_ROUTES } from '../config.js';
import { AUTH_TOKEN_INVALID, AUTH_TOKEN_EXPIRED, AUTH_UNAUTHORIZED } from '@aggregator/types';

const secret = new TextEncoder().encode(
  process.env['JWT_SECRET'] ?? 'change-me-to-a-256-bit-secret',
);

declare module 'fastify' {
  interface FastifyRequest {
    jwtUser?: {
      sub: string;
      tenant_id: string;
      role: string;
    };
  }
}

async function jwtAuthPlugin(app: FastifyInstance) {
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const path = request.url.split('?')[0];
    const routeKey = `${request.method} ${path}`;

    // Skip public routes
    if (PUBLIC_ROUTES.has(routeKey)) {
      return;
    }

    // Skip docs
    if (request.url.startsWith('/docs')) return;

    const auth = request.headers['authorization'];
    if (!auth?.startsWith('Bearer ')) {
      return reply.status(401).send({
        error: {
          code: AUTH_UNAUTHORIZED,
          message: 'Missing or malformed Authorization header',
          status: 401,
          trace_id: request.id,
        },
      });
    }

    const token = auth.slice(7);

    try {
      const { payload } = await jwtVerify(token, secret);
      request.jwtUser = {
        sub: payload['sub'] as string,
        tenant_id: payload['tenant_id'] as string,
        role: payload['role'] as string,
      };
    } catch (err: unknown) {
      const isExpired = err instanceof Error && err.message.includes('expired');
      return reply.status(401).send({
        error: {
          code: isExpired ? AUTH_TOKEN_EXPIRED : AUTH_TOKEN_INVALID,
          message: isExpired ? 'Token expired' : 'Invalid token',
          status: 401,
          trace_id: request.id,
        },
      });
    }
  });
}

export default fp(jwtAuthPlugin, { name: 'jwt-auth' });
