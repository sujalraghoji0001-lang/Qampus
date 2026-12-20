import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { GUEST_COOKIE_NAME, GUEST_COOKIE_OPTIONS, signGuestToken } from '@/lib/guest-session';
import { getEventByJoinCode, getEventBySlug } from '@/lib/store';

const JoinBodySchema = z.object({
  slug: z.string().optional(),
  joinCode: z.string().optional(),
  displayName: z.string().trim().min(1, 'Display name is required').max(60),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = JoinBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid join request' }, { status: 400 });
  }

  const event = parsed.data.slug
    ? getEventBySlug(parsed.data.slug)
    : parsed.data.joinCode
      ? getEventByJoinCode(parsed.data.joinCode)
      : null;

  if (!event) {
    return NextResponse.json({ error: 'Event not found for that slug or join code.' }, { status: 404 });
  }

  const payload = {
    participantId: crypto.randomUUID(),
    eventId: event.id,
    displayName: parsed.data.displayName,
    joinedAt: new Date().toISOString(),
  };

  const token = signGuestToken(payload);
  const res = NextResponse.json({
    ok: true,
    guestToken: token,
    participant: payload,
    event: {
      id: event.id,
      slug: event.slug,
      customTitle: event.customTitle,
      mode: event.mode,
      joinCode: event.joinCode,
    },
  });

  res.cookies.set(GUEST_COOKIE_NAME, token, GUEST_COOKIE_OPTIONS);
  return res;
}
