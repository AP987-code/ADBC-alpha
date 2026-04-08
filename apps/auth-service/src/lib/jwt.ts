import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { createHash, randomBytes } from 'crypto';

const secret = new TextEncoder().encode(
  process.env['JWT_SECRET'] ?? 'change-me-to-a-256-bit-secret',
);

export interface AccessTokenPayload extends JWTPayload {
  sub: string;       // user_id
  tenant_id: string;
  role: string;
  jti: string;
}

export interface RefreshTokenPayload extends JWTPayload {
  sub: string;
  device_id: string;
  jti: string;
}

export async function signAccessToken(payload: Omit<AccessTokenPayload, 'jti'>): Promise<string> {
  return new SignJWT({ ...payload, jti: crypto.randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(process.env['JWT_ACCESS_EXPIRES_IN'] ?? '15m')
    .sign(secret);
}

export async function signRefreshToken(
  payload: Omit<RefreshTokenPayload, 'jti'>,
): Promise<string> {
  return new SignJWT({ ...payload, jti: crypto.randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(process.env['JWT_REFRESH_EXPIRES_IN'] ?? '30d')
    .sign(secret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, secret);
  return payload as AccessTokenPayload;
}

export async function verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
  const { payload } = await jwtVerify(token, secret);
  return payload as RefreshTokenPayload;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateMagicLinkToken(): string {
  return randomBytes(32).toString('hex');
}
