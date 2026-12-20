import { NextResponse } from 'next/server';
import { getAuthenticatedHostId } from '@/lib/host-auth';
import { buildPollSnapshot, getPollByCode, setPollStatus } from '@/lib/platform-store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const poll = getPollByCode(code);
  if (!poll) return NextResponse.json({ error: 'Poll not found.' }, { status: 404 });
  return NextResponse.json({ poll: buildPollSnapshot(poll) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const hostId = await getAuthenticatedHostId();
  if (!hostId) return NextResponse.json({ error: 'Host login required.' }, { status: 401 });
  const { code } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { status?: 'OPEN' | 'CLOSED' };
  if (body.status !== 'OPEN' && body.status !== 'CLOSED') {
    return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
  }
  const updated = setPollStatus(code, body.status);
  if (!updated) return NextResponse.json({ error: 'Poll not found.' }, { status: 404 });
  return NextResponse.json({ ok: true, poll: buildPollSnapshot(updated) });
}
