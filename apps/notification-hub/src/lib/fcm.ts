import admin from 'firebase-admin';
import type { Message } from 'firebase-admin/messaging';

let initialized = false;

function getApp() {
  if (!initialized) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env['FIREBASE_PROJECT_ID'],
        clientEmail: process.env['FIREBASE_CLIENT_EMAIL'],
        privateKey: process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n'),
      }),
    });
    initialized = true;
  }
  return admin.app();
}

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export async function sendPushToToken(token: string, payload: PushPayload): Promise<void> {
  const message: Message = {
    token,
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
    android: {
      priority: 'high',
      notification: { sound: 'default', channelId: 'default' },
    },
    apns: {
      payload: { aps: { sound: 'default', badge: 1 } },
    },
  };

  await getApp().messaging().send(message);
}

export async function sendPushToTokens(tokens: string[], payload: PushPayload): Promise<{
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
}> {
  if (tokens.length === 0) return { successCount: 0, failureCount: 0, invalidTokens: [] };

  const message = {
    tokens,
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
    android: { priority: 'high' as const, notification: { sound: 'default', channelId: 'default' } },
    apns: { payload: { aps: { sound: 'default', badge: 1 } } },
  };

  const response = await getApp().messaging().sendEachForMulticast(message);
  const invalidTokens: string[] = [];

  response.responses.forEach((resp, idx) => {
    if (!resp.success && resp.error?.code === 'messaging/registration-token-not-registered') {
      invalidTokens.push(tokens[idx]!);
    }
  });

  return {
    successCount: response.successCount,
    failureCount: response.failureCount,
    invalidTokens,
  };
}
