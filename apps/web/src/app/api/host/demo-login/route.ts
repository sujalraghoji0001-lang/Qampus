import { NextResponse } from 'next/server';

export async function POST() {
  if (process.env.NODE_ENV === 'production' && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_ID !== 'not-configured') {
    return NextResponse.json(
      { error: 'Demo login is disabled when Google OAuth is configured in production.' },
      { status: 403 }
    );
  }
  const res = NextResponse.json({ ok: true, host: { id: 'demo-host-1', name: 'Faculty Host' } });
  res.cookies.set('quiz_host_demo', 'demo-host-1', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 12,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('quiz_host_demo');
  return res;
}
