import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { CreateEventInputSchema } from '@quiz/shared';
import { auth } from '@/lib/auth';
import { createEvent, getAllEvents } from '@/lib/store';

async function getAuthenticatedHostId(): Promise<string | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session?.user?.id) return session.user.id;
  } catch {
    // Better Auth DB not wired locally; fall back to explicit dev cookie if set
  }
  const cookieStore = await cookies();
  return cookieStore.get('quiz_host_demo')?.value ?? null;
}

export async function GET() {
  return NextResponse.json({ events: getAllEvents() });
}

export async function POST(request: Request) {
  const hostId = await getAuthenticatedHostId();
  if (!hostId) {
    return NextResponse.json({ error: 'Host authentication required.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = CreateEventInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid event details.' },
      { status: 400 }
    );
  }

  const created = createEvent({
    hostId,
    customTitle: parsed.data.customTitle,
    slug: parsed.data.slug,
    mode: parsed.data.mode,
    settingsJson: parsed.data.settingsJson,
    anonymityMode: (body as { anonymityMode?: 'KNOWN' | 'ANONYMOUS' })?.anonymityMode,
    ballotType: (body as { ballotType?: 'SINGLE_CHOICE' | 'MULTI_SEAT' | 'RANKED_CHOICE' })?.ballotType,
  });

  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: 409 });
  }
  return NextResponse.json({ ok: true, event: created.event }, { status: 201 });
}
