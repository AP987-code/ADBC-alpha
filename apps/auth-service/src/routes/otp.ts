import type { FastifyInstance } from 'fastify';
import { prisma } from '@aggregator/database';
import { AUTH_OTP_INVALID } from '@aggregator/types';
import { signAccessToken, signRefreshToken, hashToken } from '../lib/jwt.js';
import { sendOtp, verifyOtp } from '../lib/msg91.js';

export async function otpRoutes(app: FastifyInstance) {
  // POST /auth/otp/send
  app.post(
    '/send',
    {
      schema: {
        body: {
          type: 'object',
          required: ['phone'],
          properties: {
            phone: { type: 'string', pattern: '^\\+[1-9]\\d{7,14}$' },
          },
        },
      },
    },
    async (request, reply) => {
      const { phone } = request.body as { phone: string };
      await sendOtp(phone);
      return reply.status(204).send();
    },
  );

  // POST /auth/otp/verify
  app.post(
    '/verify',
    {
      schema: {
        body: {
          type: 'object',
          required: ['phone', 'code'],
          properties: {
            phone: { type: 'string' },
            code: { type: 'string', minLength: 6, maxLength: 6 },
            name: { type: 'string' },
            device_id: { type: 'string' },
            platform: { type: 'string', enum: ['ios', 'android', 'web'] },
          },
        },
      },
    },
    async (request, reply) => {
      const { phone, code, name, device_id, platform = 'web' } = request.body as {
        phone: string;
        code: string;
        name?: string;
        device_id?: string;
        platform?: string;
      };

      const valid = await verifyOtp(phone, code);
      if (!valid) {
        return reply.status(401).send({
          error: { code: AUTH_OTP_INVALID, message: 'Invalid or expired OTP', status: 401, trace_id: request.id },
        });
      }

      // Find or create user
      let user = await prisma.user.findUnique({ where: { phone } });
      if (!user) {
        if (!name) {
          return reply.status(400).send({
            error: { code: 'VALIDATION_ERROR', message: 'name required for new user', status: 400, trace_id: request.id },
          });
        }
        const tenant = await prisma.tenant.create({
          data: { name, slug: `${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}` },
        });
        user = await prisma.user.create({
          data: {
            tenant_id: tenant.id,
            phone,
            name,
            role: 'client',
            phone_verified: true,
          },
        });
      } else {
        await prisma.user.update({ where: { id: user.id }, data: { phone_verified: true } });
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
          update: { last_seen: new Date() },
          create: {
            user_id: user.id,
            device_id: deviceId,
            platform: platform as 'ios' | 'android' | 'web',
          },
        }),
      ]);

      return reply.send({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: 900,
        user: { id: user.id, name: user.name, phone: user.phone, role: user.role },
        is_new_user: !user,
      });
    },
  );
}
