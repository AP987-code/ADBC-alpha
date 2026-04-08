import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../app.js';
import type { FastifyInstance } from 'fastify';

// Integration tests run against real Fastify instance.
// For DB tests, use testcontainers (see auth.integration.test.ts).
// These unit-level tests mock the DB layer.

vi.mock('@aggregator/database', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    tenant: {
      create: vi.fn(),
    },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    deviceSession: {
      upsert: vi.fn(),
    },
    $transaction: vi.fn((fns) => Promise.all(fns)),
  },
}));

import { vi } from 'vitest';
import { prisma } from '@aggregator/database';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('POST /auth/register', () => {
  it('returns 400 when no email or phone provided', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'Test User', password: 'Password123!' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('returns 201 and tokens on valid registration', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.tenant.create).mockResolvedValue({ id: 'tenant-1', name: 'Test', slug: 'test', plan: 'free', kyc_status: 'unverified', status: 'active', metadata: {}, created_at: new Date(), updated_at: new Date() });
    vi.mocked(prisma.user.create).mockResolvedValue({
      id: 'user-1', tenant_id: 'tenant-1', email: 'test@example.com', phone: null,
      name: 'Test User', avatar_url: null, password_hash: 'hash', role: 'client',
      status: 'active', email_verified: false, phone_verified: false,
      created_at: new Date(), updated_at: new Date(),
    });
    vi.mocked(prisma.refreshToken.create).mockResolvedValue({} as never);

    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'test@example.com', name: 'Test User', password: 'Password123!' },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body) as { access_token: string; refresh_token: string };
    expect(body.access_token).toBeDefined();
    expect(body.refresh_token).toBeDefined();
  });
});

describe('POST /auth/login', () => {
  it('returns 401 for wrong password', async () => {
    const argon2 = await import('argon2');
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-1', tenant_id: 'tenant-1', email: 'test@example.com', phone: null,
      name: 'Test', avatar_url: null, password_hash: await argon2.hash('correct'),
      role: 'client', status: 'active', email_verified: true, phone_verified: false,
      created_at: new Date(), updated_at: new Date(),
    });

    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'test@example.com', password: 'wrong-password' },
    });

    expect(res.statusCode).toBe(401);
  });
});

describe('GET /health', () => {
  it('returns ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ status: 'ok' });
  });
});
