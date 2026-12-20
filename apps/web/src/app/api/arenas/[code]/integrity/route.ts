import { NextResponse } from 'next/server';
import { IntegrityEventTypeSchema } from '@quiz/shared';
import { z } from 'zod';
import { logArenaIntegrityEvent } from '@/lib/platform-store';

const IntegritySchema = z.object({
  participantId: z.string().min(1),
  eventType: IntegrityEventTypeSchema,
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = IntegritySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid integrity event.' }, { status: 400 });
  }
  const entry = logArenaIntegrityEvent(code, parsed.data.participantId, parsed.data.eventType);
  return NextResponse.json({ ok: Boolean(entry), entry });
}
