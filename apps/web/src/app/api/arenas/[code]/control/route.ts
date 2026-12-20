import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedHostId } from '@/lib/host-auth';
import { buildArenaPublicSnapshot, controlArena } from '@/lib/platform-store';

const ControlSchema = z.object({
  action: z.enum([
    'START',
    'NEXT',
    'SHOW_LEADERBOARD',
    'FINAL',
    'RESET',
    'TOGGLE_SHIELD',
    'SET_OVERRIDE',
  ]),
  participantId: z.string().optional(),
  accessibleOverride: z.boolean().optional(),
  canvasTextShield: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const hostId = await getAuthenticatedHostId();
  if (!hostId) return NextResponse.json({ error: 'Host login required.' }, { status: 401 });

  const { code } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = ControlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid control command.' }, { status: 400 });
  }

  const res = controlArena(code, parsed.data.action, {
    participantId: parsed.data.participantId,
    accessibleOverride: parsed.data.accessibleOverride,
    canvasTextShield: parsed.data.canvasTextShield,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 404 });

  return NextResponse.json({ ok: true, arena: buildArenaPublicSnapshot(res.arena, true) });
}
