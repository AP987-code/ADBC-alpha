import type { FastifyInstance } from 'fastify';
import * as argon2 from 'argon2';
import { prisma } from '@aggregator/database';
import {
  AUTH_INVALID_CREDENTIALS,
  AUTH_EMAIL_ALREADY_EXISTS,
  AUTH_REFRESH_TOKEN_INVALID,
  AUTH_REFRESH_TOKEN_REUSED,
  AUTH_ACCOUNT_SUSPENDED,
} from '@aggregator/types';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  generateMagicLinkToken,
} from '../lib/jwt.js';
import { sendMagicLink } from '../lib/email.js';

export async function authRoutes(app: FastifyInstance) {
  // POST /auth/register
  app.post(
    '/register',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name', 'password'],
          properties: {
            email: { type: 'string', format: 'email' },
            phone: { type: 'string', pattern: '^\\+[1-9]\\d{7,14}$' },
            name: { type: 'string', minLength: 2, maxLength: 100 },
            password: { type: 'string', minLength: 8, maxLength: 128 },
            role: { type: 'string', enum: ['client', 'partner', 'developer'] },
          },
        },
      },
    },
    async (request, reply) => {
      const { email, phone, name, password, role = 'client' } = request.body as {
        email?: string;
        phone?: string;
        name: string;
        password: string;
        role?: string;
      };

      if (!email && !phone) {
        return reply.status(400).send({
          error: { code: 'VALIDATION_ERROR', message: 'email or phone required', status: 400, trace_id: request.id },
        });
      }

      // Check uniqueness
      if (email) {
        const exists = await prisma.user.findUnique({ where: { email } });
        if (exists) {
          return reply.status(409).send({
            error: { code: AUTH_EMAIL_ALREADY_EXISTS, message: 'Email already registered', status: 409, trace_id: request.id },
          });
        }
      }

      const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 4,
      });

      // Create a default tenant for new registrations
      const tenant = await prisma.tenant.create({
        data: { name, slug: `${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}` },
      });

      const user = await prisma.user.create({
        data: {
          tenant_id: tenant.id,
          email: email ?? null,
          phone: phone ?? null,
          name,
          role: role as 'client' | 'partner' | 'developer',
          password_hash: passwordHash,
          email_verified: false,
          phone_verified: false,
        },
      });

      const [accessToken, refreshToken] = await Promise.all([
        signAccessToken({ sub: user.id, tenant_id: tenant.id, role: user.role }),
        signRefreshToken({ sub: user.id, device_id: crypto.randomUUID() }),
      ]);

      await prisma.refreshToken.create({
        data: {
          user_id: user.id,
          token_hash: hashToken(refreshToken),
          device_id: crypto.randomUUID(),
          expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      return reply.status(201).send({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: 900,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      });
    },
  );

  // POST /auth/login
  app.post(
    '/login',
    {
      schema: {
        body: {
          type: 'object',
          required: ['password'],
          properties: {
            email: { type: 'string', format: 'email' },
            phone: { type: 'string' },
            password: { type: 'string' },
            device_id: { type: 'string' },
            device_name: { type: 'string' },
            platform: { type: 'string', enum: ['ios', 'android', 'web'] },
          },
        },
      },
    },
    async (request, reply) => {
      const { email, phone, password, device_id, device_name, platform = 'web' } = request.body as {
        email?: string;
        phone?: string;
        password: string;
        device_id?: string;
        device_name?: string;
        platform?: string;
      };

      const user = email
        ? await prisma.user.findUnique({ where: { email } })
        : await prisma.user.findUnique({ where: { phone: phone! } });

      if (!user?.password_hash) {
        return reply.status(401).send({
          error: { code: AUTH_INVALID_CREDENTIALS, message: 'Invalid credentials', status: 401, trace_id: request.id },
        });
      }

      if (user.status === 'suspended') {
        return reply.status(403).send({
          error: { code: AUTH_ACCOUNT_SUSPENDED, message: 'Account suspended', status: 403, trace_id: request.id },
        });
      }

      const valid = await argon2.verify(user.password_hash, password);
      if (!valid) {
        return reply.status(401).send({
          error: { code: AUTH_INVALID_CREDENTIALS, message: 'Invalid credentials', status: 401, trace_id: request.id },
        });
      }

      const deviceId = device_id ?? crypto.randomUUID();

      const [accessToken, refreshToken] = await Promise.all([
        signAccessToken({ sub: user.id, tenant_id: user.tenant_id, role: user.role }),
        signRefreshToken({ sub: user.id, device_id: deviceId }),
      ]);

      await prisma.$transaction([
        prisma.refreshToken.create({
          data: {
            user_id: user.id,
            token_hash: hashToken(refreshToken),
            device_id: deviceId,
            expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        }),
        prisma.deviceSession.upsert({
          where: { user_id_device_id: { user_id: user.id, device_id: deviceId } },
          update: { last_seen: new Date(), device_name: device_name ?? null },
          create: {
            user_id: user.id,
            device_id: deviceId,
            device_name: device_name ?? null,
            platform: platform as 'ios' | 'android' | 'web',
          },
        }),
      ]);

      return reply.send({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: 900,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      });
    },
  );

  // POST /auth/refresh
  app.post(
    '/refresh',
    {
      schema: {
        body: {
          type: 'object',
          required: ['refresh_token'],
          properties: {
            refresh_token: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const { refresh_token } = request.body as { refresh_token: string };

      let payload;
      try {
        payload = await verifyRefreshToken(refresh_token);
      } catch {
        return reply.status(401).send({
          error: { code: AUTH_REFRESH_TOKEN_INVALID, message: 'Invalid or expired refresh token', status: 401, trace_id: request.id },
        });
      }

      const tokenHash = hashToken(refresh_token);
      const stored = await prisma.refreshToken.findUnique({ where: { token_hash: tokenHash } });

      if (!stored || stored.is_revoked) {
        // Possible token reuse — revoke all tokens for this user
        if (stored?.is_revoked) {
          await prisma.refreshToken.updateMany({
            where: { user_id: payload.sub! },
            data: { is_revoked: true },
          });
        }
        return reply.status(401).send({
          error: { code: AUTH_REFRESH_TOKEN_REUSED, message: 'Refresh token reuse detected', status: 401, trace_id: request.id },
        });
      }

      const user = await prisma.user.findUnique({ where: { id: payload.sub! } });
      if (!user || user.status !== 'active') {
        return reply.status(401).send({
          error: { code: AUTH_REFRESH_TOKEN_INVALID, message: 'User not found or inactive', status: 401, trace_id: request.id },
        });
      }

      const newRefreshToken = await signRefreshToken({ sub: user.id, device_id: payload['device_id'] as string });
      const newAccessToken = await signAccessToken({ sub: user.id, tenant_id: user.tenant_id, role: user.role });

      // Rotate refresh token
      await prisma.$transaction([
        prisma.refreshToken.update({
          where: { id: stored.id },
          data: { is_revoked: true, replaced_by: stored.id },
        }),
        prisma.refreshToken.create({
          data: {
            user_id: user.id,
            token_hash: hashToken(newRefreshToken),
            device_id: payload['device_id'] as string,
            expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        }),
      ]);

      return reply.send({
        access_token: newAccessToken,
        refresh_token: newRefreshToken,
        expires_in: 900,
      });
    },
  );

  // POST /auth/logout
  app.post(
    '/logout',
    {
      schema: {
        body: {
          type: 'object',
          required: ['refresh_token'],
          properties: {
            refresh_token: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const { refresh_token } = request.body as { refresh_token: string };
      const tokenHash = hashToken(refresh_token);
      await prisma.refreshToken.updateMany({
        where: { token_hash: tokenHash },
        data: { is_revoked: true },
      });
      return reply.status(204).send();
    },
  );

  // POST /auth/magic-link/send
  app.post(
    '/magic-link/send',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email'],
          properties: {
            email: { type: 'string', format: 'email' },
          },
        },
      },
    },
    async (request, reply) => {
      const { email } = request.body as { email: string };

      const user = await prisma.user.findUnique({ where: { email } });
      // Always return 204 — don't reveal if email exists
      if (user && user.status === 'active') {
        const token = generateMagicLinkToken();
        // Store hashed token in Redis with 15 min TTL (handled by the service via env)
        // For now, stored in refresh_tokens table with a special device_id
        await prisma.refreshToken.create({
          data: {
            user_id: user.id,
            token_hash: hashToken(token),
            device_id: 'magic-link',
            expires_at: new Date(Date.now() + 15 * 60 * 1000),
          },
        });
        await sendMagicLink(email, token);
      }

      return reply.status(204).send();
    },
  );

  // GET /auth/magic-link/verify
  app.get(
    '/magic-link/verify',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['token'],
          properties: { token: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const { token } = request.query as { token: string };
      const tokenHash = hashToken(token);

      const stored = await prisma.refreshToken.findUnique({ where: { token_hash: tokenHash } });
      if (!stored || stored.is_revoked || stored.expires_at < new Date() || stored.device_id !== 'magic-link') {
        return reply.status(401).send({
          error: { code: 'AUTH_MAGIC_LINK_INVALID', message: 'Invalid or expired magic link', status: 401, trace_id: request.id },
        });
      }

      const user = await prisma.user.findUnique({ where: { id: stored.user_id } });
      if (!user) {
        return reply.status(401).send({
          error: { code: 'AUTH_MAGIC_LINK_INVALID', message: 'User not found', status: 401, trace_id: request.id },
        });
      }

      // Consume the magic link token
      await prisma.refreshToken.update({ where: { id: stored.id }, data: { is_revoked: true } });
      if (!user.email_verified) {
        await prisma.user.update({ where: { id: user.id }, data: { email_verified: true } });
      }

      const [accessToken, refreshToken] = await Promise.all([
        signAccessToken({ sub: user.id, tenant_id: user.tenant_id, role: user.role }),
        signRefreshToken({ sub: user.id, device_id: crypto.randomUUID() }),
      ]);

      await prisma.refreshToken.create({
        data: {
          user_id: user.id,
          token_hash: hashToken(refreshToken),
          device_id: crypto.randomUUID(),
          expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      return reply.send({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: 900,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      });
    },
  );

  // GET /auth/me  (requires Bearer token)
  app.get(
    '/me',
    {
      schema: {
        headers: {
          type: 'object',
          required: ['authorization'],
          properties: { authorization: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const auth = (request.headers['authorization'] as string | undefined)?.replace('Bearer ', '');
      if (!auth) {
        return reply.status(401).send({
          error: { code: 'AUTH_UNAUTHORIZED', message: 'Missing token', status: 401, trace_id: request.id },
        });
      }

      try {
        const { verifyAccessToken } = await import('../lib/jwt.js');
        const payload = await verifyAccessToken(auth);
        const user = await prisma.user.findUnique({ where: { id: payload.sub! } });
        if (!user) throw new Error('not found');
        return reply.send({
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          tenant_id: user.tenant_id,
          email_verified: user.email_verified,
          phone_verified: user.phone_verified,
        });
      } catch {
        return reply.status(401).send({
          error: { code: 'AUTH_TOKEN_INVALID', message: 'Invalid token', status: 401, trace_id: request.id },
        });
      }
    },
  );
}
