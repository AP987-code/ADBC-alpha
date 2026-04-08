import { Redis } from 'ioredis';

const REDIS_URL = process.env['REDIS_URL'] ?? 'redis://localhost:6379';

// Main connection for commands
export const redis = new Redis(REDIS_URL, { lazyConnect: true, enableOfflineQueue: false });

// Separate publisher / subscriber connections (Redis pub/sub rules)
export const redisPub = new Redis(REDIS_URL, { lazyConnect: true });
export const redisSub = new Redis(REDIS_URL, { lazyConnect: true });

// BullMQ needs its own connection
export const bullRedis = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

// Presence helpers
const PRESENCE_KEY = 'presence:online';
const PRESENCE_TTL = 90; // seconds — heartbeat every 30s, expire after 3 missed

export async function setPresence(userId: string): Promise<void> {
  await redis.zadd(PRESENCE_KEY, Date.now(), userId);
  await redis.expire(PRESENCE_KEY, PRESENCE_TTL);
}

export async function removePresence(userId: string): Promise<void> {
  await redis.zrem(PRESENCE_KEY, userId);
}

export async function isOnline(userId: string): Promise<boolean> {
  const score = await redis.zscore(PRESENCE_KEY, userId);
  if (!score) return false;
  // Consider online if last heartbeat within 90s
  return Date.now() - Number(score) < PRESENCE_TTL * 1000;
}

// WS rate limit — sliding window per user
export async function checkWsRateLimit(userId: string, role: string): Promise<boolean> {
  const limit = role === 'partner' ? 120 : 30;
  const key = `ws_rate:${userId}`;
  const now = Date.now();
  const windowMs = 60_000;

  const pipeline = redis.pipeline();
  pipeline.zremrangebyscore(key, 0, now - windowMs);
  pipeline.zadd(key, now, `${now}`);
  pipeline.zcard(key);
  pipeline.expire(key, 60);
  const results = await pipeline.exec();
  const count = (results?.[2]?.[1] as number) ?? 0;
  return count <= limit;
}
