/**
 * Reset script — truncates all tables in dependency order.
 * Run: make reset
 * WARNING: Destroys all data. Dev only.
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({ log: ['warn', 'error'] });

async function main() {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('reset-db cannot run in production');
  }

  console.log('🗑️  Resetting database...');

  // Order matters — delete children before parents
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.dispute.deleteMany(),
    prisma.transaction.deleteMany(),
    prisma.message.deleteMany(),
    prisma.thread.deleteMany(),
    prisma.serviceSchemaVersion.deleteMany(),
    prisma.serviceManifest.deleteMany(),
    prisma.userNotificationPref.deleteMany(),
    prisma.deviceToken.deleteMany(),
    prisma.webhook.deleteMany(),
    prisma.apiKey.deleteMany(),
    prisma.developerApp.deleteMany(),
    prisma.deviceSession.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.partnerMember.deleteMany(),
    prisma.user.deleteMany(),
    prisma.tenant.deleteMany(),
  ]);

  console.log('✅ Database reset complete');
}

main()
  .catch((e) => {
    console.error('❌ Reset failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
