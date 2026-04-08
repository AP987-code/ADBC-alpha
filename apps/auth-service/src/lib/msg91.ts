/**
 * MSG91 OTP integration (replaces Twilio Verify)
 * Docs: https://msg91.com/apidoc/
 */

const MSG91_API = 'https://control.msg91.com/api/v5';

export async function sendOtp(phone: string): Promise<void> {
  const res = await fetch(`${MSG91_API}/otp`, {
    method: 'POST',
    headers: {
      authkey: process.env['MSG91_AUTH_KEY'] ?? '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      template_id: process.env['MSG91_OTP_TEMPLATE_ID'],
      mobile: phone,
      otp_length: 6,
      otp_expiry: 10, // minutes
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`MSG91 OTP send failed: ${body}`);
  }
}

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  const res = await fetch(
    `${MSG91_API}/otp/verify?mobile=${encodeURIComponent(phone)}&otp=${encodeURIComponent(code)}`,
    {
      headers: { authkey: process.env['MSG91_AUTH_KEY'] ?? '' },
    },
  );

  if (!res.ok) return false;

  const data = (await res.json()) as { type?: string };
  return data.type === 'success';
}

export async function resendOtp(phone: string, retryType: 'text' | 'voice' = 'text'): Promise<void> {
  const res = await fetch(
    `${MSG91_API}/otp/retry?mobile=${encodeURIComponent(phone)}&retrytype=${retryType}`,
    {
      headers: { authkey: process.env['MSG91_AUTH_KEY'] ?? '' },
    },
  );

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`MSG91 OTP resend failed: ${body}`);
  }
}
