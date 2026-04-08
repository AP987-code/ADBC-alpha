import { Redis } from 'ioredis';

export const redis = new Redis(process.env['REDIS_URL'] ?? 'redis://localhost:6379', {
  lazyConnect: true,
  enableOfflineQueue: false,
});

const MANIFEST_TTL = 300; // 5 minutes

export async function getCachedManifest(serviceId: string): Promise<string | null> {
  return redis.get(`manifest:${serviceId}`);
}

export async function setCachedManifest(serviceId: string, data: object): Promise<void> {
  await redis.setex(`manifest:${serviceId}`, MANIFEST_TTL, JSON.stringify(data));
}

export async function invalidateManifest(serviceId: string): Promise<void> {
  await redis.del(`manifest:${serviceId}`);
}
