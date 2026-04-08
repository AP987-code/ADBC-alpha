export const SERVICES = {
  auth: process.env['AUTH_SERVICE_URL'] ?? 'http://localhost:3001',
  messaging: process.env['MESSAGING_SERVICE_URL'] ?? 'http://localhost:3002',
  registry: process.env['SERVICE_REGISTRY_URL'] ?? 'http://localhost:3003',
  payment: process.env['PAYMENT_SERVICE_URL'] ?? 'http://localhost:3004',
  notifications: process.env['NOTIFICATION_HUB_URL'] ?? 'http://localhost:3005',
} as const;

export type ServiceName = keyof typeof SERVICES;

// Routes that do NOT require JWT authentication
export const PUBLIC_ROUTES = new Set([
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/refresh',
  'POST /auth/otp/send',
  'POST /auth/otp/verify',
  'POST /auth/magic-link/send',
  'GET /auth/magic-link/verify',
  'GET /auth/google',
  'GET /auth/google/callback',
  'GET /health',
  'GET /docs',
]);
