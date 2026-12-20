import { NextResponse } from 'next/server';
import { getAuthenticatedHostId } from '@/lib/host-auth';
import { buildArenaPublicSnapshot, getArenaByCode, updateArenaConfig } from '@/lib/platform-store';

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const arena = getArenaByCode(code);
  if (!arena) {
    return NextResponse.json({ error: 'Arena not found for that code.' }, { status: 404 });
  }
  const url = new URL(request.url);
  const wantsHost = url.searchParams.get('role') === 'host';
  const hostId = wantsHost ? await getAuthenticatedHostId() : null;
  const includeHost = Boolean(wantsHost && hostId);

  return NextResponse.json({
    arena: buildArenaPublicSnapshot(arena, includeHost),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const hostId = await getAuthenticatedHostId();
  if (!hostId) return NextResponse.json({ error: 'Host login required.' }, { status: 401 });
  const { code } = await context.params;
  const body = await request.json().catch(() => ({}));
  const updated = updateArenaConfig(code, body);
  if (!updated) return NextResponse.json({ error: 'Arena not found.' }, { status: 404 });
  return NextResponse.json({ ok: true, arena: buildArenaPublicSnapshot(updated, true) });
}
