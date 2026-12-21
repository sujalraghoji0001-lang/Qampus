import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedHost } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';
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
  const host = await getAuthenticatedHost();
  if (!host) return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });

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

  appendHostAuditLog({
    hostId: host.id,
    hostEmail: host.email,
    action: 'ARENA_CONTROL',
    resourceType: 'ARENA',
    resourceCode: res.arena.code,
    summary: `Host executed ${parsed.data.action} on arena ${res.arena.code}`,
    metadata: { action: parsed.data.action, phase: res.arena.phase },
  });

  return NextResponse.json({ ok: true, arena: buildArenaPublicSnapshot(res.arena, true) });
}
