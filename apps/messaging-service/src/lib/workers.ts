import { Queue, Worker } from 'bullmq';
import { bullRedis } from './redis.js';

// ── Queue definitions ─────────────────────────────────────────────────────

export const pushNotificationQueue = new Queue('push-notifications', { connection: bullRedis });
export const webhookQueue = new Queue('webhook-dispatch', { connection: bullRedis });

// ── Push notification worker ──────────────────────────────────────────────

export const pushWorker = new Worker(
  'push-notifications',
  async (job) => {
    const { user_id, notification } = job.data as {
      user_id: string;
      notification: { title: string; body: string; data?: Record<string, string> };
    };

    // Call notification hub to send FCM push
    const res = await fetch(
      `${process.env['NOTIFICATION_HUB_URL'] ?? 'http://localhost:3005'}/notifications/send`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id, ...notification }),
      },
    );

    if (!res.ok) {
      throw new Error(`Push notification failed for user ${user_id}: ${res.status}`);
    }
  },
  { connection: bullRedis, concurrency: 10 },
);

// ── Webhook dispatch worker ───────────────────────────────────────────────

export const webhookWorker = new Worker(
  'webhook-dispatch',
  async (job) => {
    const { endpoint, event, payload, secret } = job.data as {
      endpoint: string;
      event: string;
      payload: object;
      secret: string;
    };

    const body = JSON.stringify({ event, data: payload, timestamp: Date.now() });
    const sig = await computeHmac(secret, body);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Aggregator-Signature': sig,
        'X-Aggregator-Event': event,
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      throw new Error(`Webhook delivery failed to ${endpoint}: ${res.status}`);
    }
  },
  {
    connection: bullRedis,
    concurrency: 20,
  },
);

async function computeHmac(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return Buffer.from(sig).toString('hex');
}
