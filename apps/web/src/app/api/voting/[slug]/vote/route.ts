import { NextResponse } from 'next/server';
import { z } from 'zod';
import { castAnonymousVote, castKnownVote, getEventBySlug, store } from '@/lib/store';

const VoteBodySchema = z.object({
  selections: z.array(z.string().min(1)).min(1, 'Select at least one candidate or proposal.'),
  // Known mode fields
  voterName: z.string().optional(),
  voterIdentifier: z.string().optional(),
  // Anonymous mode fields
  accessCode: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const event = getEventBySlug(slug);
  if (!event || event.mode !== 'VOTING_MODE') {
    return NextResponse.json({ error: 'Election not found.' }, { status: 404 });
  }
  if (event.status !== 'OPEN') {
    return NextResponse.json({ error: 'This election is not currently open for voting.' }, { status: 403 });
  }

  const config = store.electionConfigs.get(event.id);
  if (!config) {
    return NextResponse.json({ error: 'Election configuration missing.' }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  const parsed = VoteBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid ballot.' }, { status: 400 });
  }

  if (config.ballotType === 'SINGLE_CHOICE' && parsed.data.selections.length !== 1) {
    return NextResponse.json({ error: 'Select exactly one choice.' }, { status: 400 });
  }
  if (config.ballotType === 'MULTI_SEAT' && parsed.data.selections.length > config.maxSelections) {
    return NextResponse.json({ error: `Select at most ${config.maxSelections} candidates.` }, { status: 400 });
  }

  if (config.anonymityMode === 'KNOWN') {
    if (!parsed.data.voterName?.trim() || !parsed.data.voterIdentifier?.trim()) {
      return NextResponse.json({ error: 'Voter Name and Roll/ID are required for known voting.' }, { status: 400 });
    }
    const res = castKnownVote({
      eventId: event.id,
      voterName: parsed.data.voterName,
      voterIdentifier: parsed.data.voterIdentifier,
      selections: parsed.data.selections,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 409 });
    return NextResponse.json({ ok: true, mode: 'KNOWN', voteId: res.vote.id });
  }

  // ANONYMOUS double-envelope mode
  if (!parsed.data.accessCode?.trim()) {
    return NextResponse.json({ error: 'A single-use secret voting code is required.' }, { status: 400 });
  }
  const res = castAnonymousVote({
    eventId: event.id,
    accessCode: parsed.data.accessCode,
    selections: parsed.data.selections,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 409 });

  return NextResponse.json({
    ok: true,
    mode: 'ANONYMOUS',
    receiptHash: res.receiptHash,
    flushedCount: res.flushedCount,
  });
}
