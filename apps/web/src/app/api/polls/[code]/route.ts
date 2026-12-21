import { NextResponse } from 'next/server';
import { getAuthenticatedHost } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';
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
  const host = await getAuthenticatedHost();
  if (!host) return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });
  const { code } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { status?: 'OPEN' | 'CLOSED' };
  if (body.status !== 'OPEN' && body.status !== 'CLOSED') {
    return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
  }
  const updated = setPollStatus(code, body.status);
  if (!updated) return NextResponse.json({ error: 'Poll not found.' }, { status: 404 });
  appendHostAuditLog({
    hostId: host.id,
    hostEmail: host.email,
    action: 'POLL_UPDATED',
    resourceType: 'POLL',
    resourceCode: updated.code,
    summary: `Set poll ${updated.code} status to ${body.status}`,
    metadata: { status: body.status },
  });
  return NextResponse.json({ ok: true, poll: buildPollSnapshot(updated) });
}
