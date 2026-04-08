import Razorpay from 'razorpay';
import { createHmac } from 'crypto';

export const razorpay = new Razorpay({
  key_id: process.env['RAZORPAY_KEY_ID'] ?? '',
  key_secret: process.env['RAZORPAY_KEY_SECRET'] ?? '',
});

export function verifyWebhookSignature(body: string, signature: string): boolean {
  const secret = process.env['RAZORPAY_WEBHOOK_SECRET'] ?? '';
  const expected = createHmac('sha256', secret).update(body).digest('hex');
  return expected === signature;
}

export function computePlatformFee(amountPaise: number, isFreePlan: boolean): number {
  const amount = amountPaise / 100;
  let feePaise: number;

  if (amount <= 500) {
    feePaise = 1000; // flat ₹10
  } else if (amount <= 5000) {
    feePaise = Math.round(amountPaise * 0.025);
  } else if (amount <= 50000) {
    feePaise = Math.round(amountPaise * 0.02);
  } else {
    feePaise = Math.round(amountPaise * 0.015);
  }

  if (isFreePlan) {
    feePaise += Math.round(amountPaise * 0.01);
  }

  return feePaise;
}
