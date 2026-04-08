import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { authRoutes } from './routes/auth.js';
import { otpRoutes } from './routes/otp.js';
import { errorHandler } from './plugins/error-handler.js';

export async function buildApp() {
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

  // ── Plugins ──────────────────────────────────────────────────────────────
  await app.register(helmet);
  await app.register(cors, {
    origin: [
      process.env['PARTNER_DASHBOARD_URL'] ?? 'http://localhost:5173',
      process.env['CLIENT_WEB_URL'] ?? 'http://localhost:3006',
      process.env['DEVELOPER_PORTAL_URL'] ?? 'http://localhost:3007',
    ],
    credentials: true,
  });
  await app.register(cookie, {
    secret: process.env['JWT_SECRET'] ?? 'change-me',
  });

  await app.register(swagger, {
    openapi: {
      info: { title: 'Auth Service', version: '1.0.0' },
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
    },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  // ── Error handler ─────────────────────────────────────────────────────────
  app.setErrorHandler(errorHandler);

  // ── Routes ────────────────────────────────────────────────────────────────
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(otpRoutes, { prefix: '/auth/otp' });

  app.get('/health', async () => ({ status: 'ok', service: 'auth-service' }));

  return app;
}
