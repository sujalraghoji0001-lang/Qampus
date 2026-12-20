import crypto from 'node:crypto';
import type { GuestSessionPayload } from '@quiz/shared';

export interface SocketAuthIdentity {
  role: 'HOST' | 'PARTICIPANT';
  eventId: string;
  userId?: string;
  participant?: GuestSessionPayload;
}

export function verifyGuestToken(token: string, secret: string): GuestSessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const expected = crypto
      .createHmac('sha256', secret)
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

/**
 * Verifies a Better Auth one-time token against the Next.js web origin.
 * Cross-service host Socket.IO authentication uses this single-use token
 * rather than leaking session cookies across origins.
 */
export async function verifyHostOneTimeToken(
  token: string,
  authBaseUrl: string
): Promise<{ userId: string } | null> {
  try {
    const res = await fetch(`${authBaseUrl.replace(/\/$/, '')}/api/auth/one-time-token/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: { id?: string } };
    if (!data?.user?.id) return null;
    return { userId: data.user.id };
  } catch {
    return null;
  }
}
