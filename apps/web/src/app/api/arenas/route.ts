import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedHost, getAuthenticatedHostId } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';
import { createArena, listArenas } from '@/lib/platform-store';

const CreateArenaSchema = z.object({
  title: z.string().trim().min(2, 'Enter an Arena title.').max(120),
  defaultTimeLimitSeconds: z.coerce.number().int().min(5).max(300).default(20),
  scheduledAt: z.string().nullable().optional(),
  canvasTextShield: z.boolean().optional().default(false),
  questions: z
    .array(
      z.object({
        promptText: z.string().trim().min(1, 'Question text is required.'),
        options: z
          .array(
            z.object({
              id: z.string().min(1),
              label: z.string().trim().min(1, 'Option text cannot be empty.'),
            })
          )
          .min(2, 'Each question needs at least 2 options.'),
        correctOptionId: z.string().min(1),
        timeLimitSeconds: z.coerce.number().int().min(5).max(300).optional(),
        points: z.coerce.number().int().min(100).max(10000).optional(),
      })
    )
    .min(1, 'Add at least 1 question to launch an Arena.'),
});

export async function GET() {
  const hostId = await getAuthenticatedHostId();
  const arenas = listArenas().map((a) => ({
    id: a.id,
    title: a.title,
    code: a.code,
    phase: a.phase,
    defaultTimeLimitSeconds: a.defaultTimeLimitSeconds,
    scheduledAt: a.scheduledAt,
    questionCount: a.questions.length,
    participantsCount: a.participants.length,
    createdAt: a.createdAt,
    isMine: Boolean(hostId && a.hostId === hostId),
  }));
  return NextResponse.json({ arenas });
}

export async function POST(request: Request) {
  const host = await getAuthenticatedHost();
  if (!host) {
    return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = CreateArenaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid Arena configuration.' },
      { status: 400 }
    );
  }
  const arena = createArena({
    hostId: host.id,
    title: parsed.data.title,
    defaultTimeLimitSeconds: parsed.data.defaultTimeLimitSeconds,
    scheduledAt: parsed.data.scheduledAt || null,
    canvasTextShield: parsed.data.canvasTextShield,
    questions: parsed.data.questions,
  });
  appendHostAuditLog({
    hostId: host.id,
    hostEmail: host.email,
    action: 'ARENA_CREATED',
    resourceType: 'ARENA',
    resourceCode: arena.code,
    summary: `Created arena "${arena.title}" (${arena.code})`,
    metadata: { questionCount: arena.questions.length },
  });
  return NextResponse.json({ ok: true, arena }, { status: 201 });
}
