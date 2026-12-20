import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildArenaPublicSnapshot, joinArenaParticipant } from '@/lib/platform-store';

const JoinSchema = z.object({
  displayName: z.string().trim().min(1, 'Enter your display name.').max(50),
  participantId: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = JoinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid join request.' },
      { status: 400 }
    );
  }
  const result = joinArenaParticipant(code, parsed.data.displayName, parsed.data.participantId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({
    ok: true,
    participant: result.participant,
    arena: buildArenaPublicSnapshot(result.arena, false),
  });
}
