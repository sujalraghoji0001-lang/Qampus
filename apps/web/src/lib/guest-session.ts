import crypto from 'node:crypto';
import type { GuestSessionPayload } from '@quiz/shared';

const COOKIE_NAME = 'quiz_guest_session';

function getSecret(): string {
  return process.env.GUEST_SESSION_SECRET ?? 'dev-guest-session-secret-change-me';
}

export function signGuestToken(payload: GuestSessionPayload): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function verifyGuestToken(token: string): GuestSessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const expected = crypto
      .createHmac('sha256', getSecret())
      .update(payloadB64)
      .digest('base64url');

    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.participantId || !parsed.eventId || !parsed.displayName) return null;
    return parsed as GuestSessionPayload;
  } catch {
    return null;
  }
}

export const GUEST_COOKIE_NAME = COOKIE_NAME;

export const GUEST_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24, // 24h ephemeral session
};
