import { PrismaClient } from '@prisma/client';

// Singleton pattern — one PrismaClient per service process
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env['NODE_ENV'] === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env['NODE_ENV'] !== 'production') {
  globalForPrisma.prisma = prisma;
}

// Set RLS tenant context before every query
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: PrismaClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET app.tenant_id = '${tenantId}'`);
    return fn(tx as unknown as PrismaClient);
  });
}

export { PrismaClient } from '@prisma/client';
export * from '@prisma/client';
