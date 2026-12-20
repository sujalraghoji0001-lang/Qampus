import { NextResponse } from 'next/server';
import { computeElectionTally, flushAnonymousStagingBuffer, getEventBySlug, store } from '@/lib/store';

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const event = getEventBySlug(slug);
  if (!event || event.mode !== 'VOTING_MODE') {
    return NextResponse.json({ error: 'Election not found.' }, { status: 404 });
  }

  event.status = 'CLOSED';
  event.updatedAt = new Date().toISOString();
  const flushed = flushAnonymousStagingBuffer(event.id, true);
  const tally = computeElectionTally(event.id);
  const config = store.electionConfigs.get(event.id);

  return NextResponse.json({
    ok: true,
    anonymityMode: config?.anonymityMode,
    flushedOnClose: flushed,
    tally,
  });
}
