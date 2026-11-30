// src/shared/utils/jwt.ts
import { SignJWT, jwtVerify, importJWK } from 'jose';
import { getEnv } from '@/config/env';
import { AuthSessionPayload } from '@/modules/auth/auth.types';

/**
 * Helper to sign a JWT payload.
 * `options` can contain `expiresIn` (e.g. '7d') or a numeric seconds value.
 */
export async function signJwt(
  payload: Record<string, unknown>,
  options: { expiresIn?: string | number } = {}
): Promise<string> {
  const env = getEnv();
  const secret = new TextEncoder().encode(env.SESSION_SECRET);
  const sign = new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt();
  if (options.expiresIn) {
    sign.setExpirationTime(options.expiresIn);
  }
  return sign.sign(secret);
}

/** Verify a JWT token and return the decoded payload (or null on failure). */
export async function verifyJwt(token: string): Promise<AuthSessionPayload | null> {
  const env = getEnv();
  const secret = new TextEncoder().encode(env.SESSION_SECRET);
  try {
    const { payload } = await jwtVerify(token, secret);
    // The payload may include standard JWT claims; we cast to our type.
    return payload as unknown as AuthSessionPayload;
  } catch {
    return null;
  }
}
