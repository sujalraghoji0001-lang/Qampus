import { NextResponse } from 'next/server';
import { getEventBySlug, store } from '@/lib/store';

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const event = getEventBySlug(slug);
  if (!event || event.mode !== 'VOTING_MODE') {
    return NextResponse.json({ error: 'Election not found.' }, { status: 404 });
  }

  const url = new URL(request.url);
  const receipt = url.searchParams.get('receipt')?.trim() ?? '';
  if (!receipt) {
    return NextResponse.json({ error: 'Receipt hash is required.' }, { status: 400 });
  }

  if (event.status !== 'CLOSED') {
    return NextResponse.json({
      verified: false,
      sealed: true,
      message: 'Ballots remain sealed until the poll closes. Please check back after close to verify your receipt hash.',
    });
  }

  const ballots = store.anonBallots.get(event.id) ?? [];
  const exists = ballots.some((b) => b.receiptHash === receipt);
  return NextResponse.json({
    verified: exists,
    sealed: false,
    message: exists
      ? 'Verified: your anonymized receipt hash is recorded in the final shuffled ballot box.'
      : 'Receipt hash not found in the closed ballot box.',
  });
}
