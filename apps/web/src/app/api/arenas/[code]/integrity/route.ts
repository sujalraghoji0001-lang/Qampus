import { NextResponse } from 'next/server';
import { IntegrityEventTypeSchema } from '@quiz/shared';
import { z } from 'zod';
import { appendHostAuditLog } from '@/lib/host-logs';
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
  const result = logArenaIntegrityEvent(code, parsed.data.participantId, parsed.data.eventType);
  if (result) {
    appendHostAuditLog({
      hostId: result.hostId,
      hostEmail: null,
      action: 'INTEGRITY_ALERT',
      resourceType: 'ARENA',
      resourceCode: result.arenaCode,
      summary: `Cheating alert (${parsed.data.eventType}) for ${result.affectedDisplayName} on Q${result.entry.questionIndex + 1}; only that participant was excluded from the leaderboard.`,
      metadata: {
        participantId: result.affectedParticipantId,
        eventType: parsed.data.eventType,
        questionIndex: result.entry.questionIndex + 1,
        onlyAffectedParticipant: true,
      },
    });
  }
  return NextResponse.json({
    ok: Boolean(result),
    entry: result?.entry ?? null,
    affectedParticipantId: result?.affectedParticipantId ?? null,
    excludedFromLeaderboard: result?.excludedFromLeaderboard ?? false,
    message: result
      ? 'Integrity violation recorded for you only. Other participants are unaffected.'
      : null,
  });
}
