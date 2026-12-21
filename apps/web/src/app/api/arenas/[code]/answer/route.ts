import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildArenaPublicSnapshot, getArenaByCode, submitArenaAnswer } from '@/lib/platform-store';

const AnswerSchema = z.object({
  participantId: z.string().min(1),
  questionId: z.string().min(1),
  optionId: z.string().min(1),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = AnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid answer payload.' }, { status: 400 });
  }

  const res = submitArenaAnswer(
    code,
    parsed.data.participantId,
    parsed.data.questionId,
    parsed.data.optionId
  );
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 409 });

  const arena = getArenaByCode(code);
  return NextResponse.json({
    ok: true,
    responseTimeMs: res.responseTimeMs,
    isFair: res.isFair,
    disqualificationReason: res.disqualificationReason,
    arena: arena ? buildArenaPublicSnapshot(arena, false) : null,
  });
}
