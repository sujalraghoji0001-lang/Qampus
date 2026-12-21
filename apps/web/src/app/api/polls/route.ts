import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedHost } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';
import { buildPollSnapshot, createPoll, listPolls } from '@/lib/platform-store';

const CreatePollSchema = z.object({
  question: z.string().trim().min(2, 'Enter a poll question.').max(240),
  description: z.string().max(400).optional().default(''),
  anonymityMode: z.enum(['ANONYMOUS', 'ANNOUNCED']).default('ANONYMOUS'),
  allowMultiple: z.boolean().optional().default(false),
  options: z.array(z.string().trim().min(1)).min(2, 'Add at least 2 options.').max(12),
});

export async function GET() {
  const polls = listPolls().map((p) => buildPollSnapshot(p));
  return NextResponse.json({ polls });
}

export async function POST(request: Request) {
  const host = await getAuthenticatedHost();
  if (!host) return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = CreatePollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid poll configuration.' },
      { status: 400 }
    );
  }
  const poll = createPoll({
    hostId: host.id,
    question: parsed.data.question,
    description: parsed.data.description,
    anonymityMode: parsed.data.anonymityMode,
    allowMultiple: parsed.data.allowMultiple,
    options: parsed.data.options,
  });
  appendHostAuditLog({
    hostId: host.id,
    hostEmail: host.email,
    action: 'POLL_CREATED',
    resourceType: 'POLL',
    resourceCode: poll.code,
    summary: `Created ${poll.anonymityMode.toLowerCase()} poll (${poll.code})`,
    metadata: { optionCount: poll.options.length, anonymityMode: poll.anonymityMode },
  });
  return NextResponse.json({ ok: true, poll: buildPollSnapshot(poll) }, { status: 201 });
}
