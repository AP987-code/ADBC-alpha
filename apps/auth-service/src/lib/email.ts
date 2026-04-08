/**
 * SendGrid email helpers — magic links + onboarding
 */

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(opts: SendEmailOptions): Promise<void> {
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env['SENDGRID_API_KEY'] ?? ''}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: opts.to }] }],
      from: {
        email: process.env['SENDGRID_FROM_EMAIL'] ?? 'noreply@aggregator.io',
        name: process.env['SENDGRID_FROM_NAME'] ?? 'Aggregator',
      },
      subject: opts.subject,
      content: [
        { type: 'text/plain', value: opts.text },
        { type: 'text/html', value: opts.html },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`SendGrid send failed: ${body}`);
  }
}

export async function sendMagicLink(email: string, token: string): Promise<void> {
  const url = `${process.env['APP_URL'] ?? 'http://localhost:3000'}/auth/magic?token=${token}`;
  await sendEmail({
    to: email,
    subject: 'Sign in to Aggregator',
    text: `Click this link to sign in: ${url}\n\nThis link expires in 15 minutes.`,
    html: `
      <p>Click the button below to sign in to Aggregator:</p>
      <a href="${url}" style="background:#4F46E5;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">
        Sign In
      </a>
      <p style="color:#666;font-size:12px;">This link expires in 15 minutes. If you didn't request this, ignore this email.</p>
    `,
  });
}
