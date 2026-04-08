/**
 * Seed script — populates the dev database with realistic test data.
 * Run: make seed
 *
 * Creates:
 *   - 3 tenants (1 client-only, 2 partner tenants)
 *   - 5 users (2 clients, 2 partner agents, 1 ops)
 *   - 2 service manifests
 *   - 3 threads with messages
 *   - 1 transaction (in_escrow)
 */

import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';

const prisma = new PrismaClient({ log: ['warn', 'error'] });

async function main() {
  console.log('🌱 Seeding database...');

  // ── Tenants ────────────────────────────────────────────────────────────────
  const clientTenant = await prisma.tenant.upsert({
    where: { slug: 'test-clients' },
    update: {},
    create: {
      id: 'aaaaaaaa-0000-0000-0000-000000000001',
      name: 'Test Clients',
      slug: 'test-clients',
      plan: 'free',
      kyc_status: 'verified',
      status: 'active',
    },
  });

  const partnerTenant1 = await prisma.tenant.upsert({
    where: { slug: 'sharma-plumbing' },
    update: {},
    create: {
      id: 'aaaaaaaa-0000-0000-0000-000000000002',
      name: 'Sharma Plumbing Services',
      slug: 'sharma-plumbing',
      plan: 'starter',
      kyc_status: 'verified',
      status: 'active',
    },
  });

  const partnerTenant2 = await prisma.tenant.upsert({
    where: { slug: 'delhi-tutors' },
    update: {},
    create: {
      id: 'aaaaaaaa-0000-0000-0000-000000000003',
      name: 'Delhi Tutors',
      slug: 'delhi-tutors',
      plan: 'growth',
      kyc_status: 'verified',
      status: 'active',
    },
  });

  console.log('✓ Tenants created');

  // ── Password hash ──────────────────────────────────────────────────────────
  const passwordHash = await argon2.hash('Password123!');

  // ── Users ──────────────────────────────────────────────────────────────────
  const client1 = await prisma.user.upsert({
    where: { email: 'ravi@test.com' },
    update: {},
    create: {
      id: 'bbbbbbbb-0000-0000-0000-000000000001',
      tenant_id: clientTenant.id,
      email: 'ravi@test.com',
      phone: '+919876543210',
      name: 'Ravi Kumar',
      role: 'client',
      status: 'active',
      email_verified: true,
      phone_verified: true,
      password_hash: passwordHash,
    },
  });

  const client2 = await prisma.user.upsert({
    where: { email: 'priya@test.com' },
    update: {},
    create: {
      id: 'bbbbbbbb-0000-0000-0000-000000000002',
      tenant_id: clientTenant.id,
      email: 'priya@test.com',
      phone: '+919876543211',
      name: 'Priya Sharma',
      role: 'client',
      status: 'active',
      email_verified: true,
      phone_verified: true,
      password_hash: passwordHash,
    },
  });

  const partner1 = await prisma.user.upsert({
    where: { email: 'ram@sharma-plumbing.com' },
    update: {},
    create: {
      id: 'bbbbbbbb-0000-0000-0000-000000000003',
      tenant_id: partnerTenant1.id,
      email: 'ram@sharma-plumbing.com',
      phone: '+919876543212',
      name: 'Ram Sharma',
      role: 'partner',
      status: 'active',
      email_verified: true,
      phone_verified: true,
      password_hash: passwordHash,
    },
  });

  const partner2 = await prisma.user.upsert({
    where: { email: 'amit@delhi-tutors.com' },
    update: {},
    create: {
      id: 'bbbbbbbb-0000-0000-0000-000000000004',
      tenant_id: partnerTenant2.id,
      email: 'amit@delhi-tutors.com',
      phone: '+919876543213',
      name: 'Amit Verma',
      role: 'partner',
      status: 'active',
      email_verified: true,
      phone_verified: true,
      password_hash: passwordHash,
    },
  });

  const opsUser = await prisma.user.upsert({
    where: { email: 'ops@aggregator.io' },
    update: {},
    create: {
      id: 'bbbbbbbb-0000-0000-0000-000000000005',
      tenant_id: clientTenant.id,
      email: 'ops@aggregator.io',
      name: 'Ops Team',
      role: 'ops',
      status: 'active',
      email_verified: true,
      phone_verified: false,
      password_hash: passwordHash,
    },
  });

  // ── Partner members ────────────────────────────────────────────────────────
  await prisma.partnerMember.upsert({
    where: { user_id: partner1.id },
    update: {},
    create: {
      tenant_id: partnerTenant1.id,
      user_id: partner1.id,
      role: 'owner',
      invited_by: partner1.id,
    },
  });

  await prisma.partnerMember.upsert({
    where: { user_id: partner2.id },
    update: {},
    create: {
      tenant_id: partnerTenant2.id,
      user_id: partner2.id,
      role: 'owner',
      invited_by: partner2.id,
    },
  });

  console.log('✓ Users created');

  // ── Service manifests ──────────────────────────────────────────────────────
  const service1 = await prisma.serviceManifest.upsert({
    where: { slug: 'sharma-plumbing-basic' },
    update: {},
    create: {
      id: 'cccccccc-0000-0000-0000-000000000001',
      tenant_id: partnerTenant1.id,
      slug: 'sharma-plumbing-basic',
      name: 'Basic Plumbing Repair',
      description: 'Tap repairs, pipe fixes, drain unclogging. Same-day service in Delhi NCR.',
      category: 'home_services',
      schema_version: '1.0.0',
      schema: {
        fields: [
          { name: 'issue_type', type: 'select', options: ['tap_leak', 'pipe_burst', 'drain_clog', 'other'] },
          { name: 'address', type: 'text', required: true },
          { name: 'preferred_time', type: 'datetime' },
          { name: 'description', type: 'textarea' },
        ],
      },
      pricing: { type: 'fixed', amount_paise: 49900, currency: 'INR', description: 'Starting ₹499' },
      location: {
        city: 'Delhi',
        state: 'Delhi',
        pincode: '110001',
        service_radius_km: 25,
        lat: 28.6139,
        lng: 77.2090,
      },
      is_active: true,
    },
  });

  const service2 = await prisma.serviceManifest.upsert({
    where: { slug: 'delhi-tutors-math-12' },
    update: {},
    create: {
      id: 'cccccccc-0000-0000-0000-000000000002',
      tenant_id: partnerTenant2.id,
      slug: 'delhi-tutors-math-12',
      name: 'Class 12 Mathematics Tutoring',
      description: 'CBSE + JEE maths coaching. Online and offline sessions.',
      category: 'tutoring',
      schema_version: '1.0.0',
      schema: {
        fields: [
          { name: 'board', type: 'select', options: ['CBSE', 'ICSE', 'IB'] },
          { name: 'topics', type: 'multiselect', options: ['Calculus', 'Algebra', 'Trigonometry', 'Statistics'] },
          { name: 'mode', type: 'select', options: ['online', 'offline'] },
          { name: 'sessions_per_week', type: 'number', min: 1, max: 7 },
        ],
      },
      pricing: { type: 'hourly', amount_paise: 80000, currency: 'INR', description: '₹800/hour' },
      location: {
        city: 'Delhi',
        state: 'Delhi',
        pincode: '110005',
        service_radius_km: 15,
        lat: 28.6517,
        lng: 77.2219,
      },
      is_active: true,
    },
  });

  console.log('✓ Services created');

  // ── Threads ────────────────────────────────────────────────────────────────
  const thread1 = await prisma.thread.upsert({
    where: { id: 'dddddddd-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: 'dddddddd-0000-0000-0000-000000000001',
      tenant_id: partnerTenant1.id,
      type: 'inquiry',
      status: 'open',
      client_id: client1.id,
      partner_id: partner1.id,
      service_id: service1.id,
      title: 'Kitchen tap leaking',
      last_message_at: new Date(),
    },
  });

  const thread2 = await prisma.thread.upsert({
    where: { id: 'dddddddd-0000-0000-0000-000000000002' },
    update: {},
    create: {
      id: 'dddddddd-0000-0000-0000-000000000002',
      tenant_id: partnerTenant2.id,
      type: 'booking',
      status: 'confirmed',
      client_id: client2.id,
      partner_id: partner2.id,
      service_id: service2.id,
      title: 'Maths tutoring - Class 12 CBSE',
      last_message_at: new Date(),
    },
  });

  const thread3 = await prisma.thread.upsert({
    where: { id: 'dddddddd-0000-0000-0000-000000000003' },
    update: {},
    create: {
      id: 'dddddddd-0000-0000-0000-000000000003',
      tenant_id: partnerTenant1.id,
      type: 'order',
      status: 'completed',
      client_id: client1.id,
      partner_id: partner1.id,
      service_id: service1.id,
      title: 'Bathroom drain repair',
      last_message_at: new Date(Date.now() - 86400000),
    },
  });

  console.log('✓ Threads created');

  // ── Messages ───────────────────────────────────────────────────────────────
  const messageData = [
    {
      thread_id: thread1.id,
      tenant_id: partnerTenant1.id,
      sender_id: client1.id,
      sender_role: 'client' as const,
      type: 'text' as const,
      content: { text: 'Hi, my kitchen tap has been dripping for 2 days. Can you come today?' },
      delivery_status: 'read' as const,
    },
    {
      thread_id: thread1.id,
      tenant_id: partnerTenant1.id,
      sender_id: partner1.id,
      sender_role: 'partner' as const,
      type: 'text' as const,
      content: { text: 'Yes, I can come between 3-5 PM today. Please share your address.' },
      delivery_status: 'delivered' as const,
    },
    {
      thread_id: thread2.id,
      tenant_id: partnerTenant2.id,
      sender_id: client2.id,
      sender_role: 'client' as const,
      type: 'text' as const,
      content: { text: 'Hello, I need tutoring for Class 12 Maths. Can you do online sessions?' },
      delivery_status: 'read' as const,
    },
    {
      thread_id: thread2.id,
      tenant_id: partnerTenant2.id,
      sender_id: partner2.id,
      sender_role: 'partner' as const,
      type: 'text' as const,
      content: { text: 'Absolutely! I specialize in CBSE Class 12. First session is free. When are you available?' },
      delivery_status: 'read' as const,
    },
    {
      thread_id: thread3.id,
      tenant_id: partnerTenant1.id,
      sender_id: partner1.id,
      sender_role: 'partner' as const,
      type: 'status_update' as const,
      content: { old_status: 'processing', new_status: 'completed', reason: 'Work completed successfully' },
      delivery_status: 'read' as const,
    },
  ];

  for (const msg of messageData) {
    await prisma.message.create({ data: msg });
  }

  console.log('✓ Messages created');

  // ── Transaction (in escrow) ────────────────────────────────────────────────
  await prisma.transaction.upsert({
    where: { razorpay_order_id: 'order_test_001' },
    update: {},
    create: {
      tenant_id: partnerTenant1.id,
      thread_id: thread3.id,
      client_id: client1.id,
      partner_id: partner1.id,
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      amount_paise: 49900,
      platform_fee_paise: 1000,
      partner_payout_paise: 48900,
      currency: 'INR',
      status: 'released',
      escrow_release_at: new Date(Date.now() - 172800000),
      released_at: new Date(Date.now() - 86400000),
    },
  });

  console.log('✓ Transactions created');

  console.log('\n✅ Seed complete!\n');
  console.log('Test credentials (all passwords: Password123!):');
  console.log('  Client:  ravi@test.com / priya@test.com');
  console.log('  Partner: ram@sharma-plumbing.com / amit@delhi-tutors.com');
  console.log('  Ops:     ops@aggregator.io');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
