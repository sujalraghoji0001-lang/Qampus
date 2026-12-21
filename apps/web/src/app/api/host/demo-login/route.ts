import { NextResponse } from 'next/server';

/**
 * Demo/bypass host login is permanently disabled.
 * Hosts must authenticate strictly through Google OAuth via Better Auth (/api/auth/*).
 */
export async function POST() {
  return NextResponse.json(
    { error: 'Demo login is disabled. Hosts must sign in with a Google account.' },
    { status: 403 }
  );
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  // Clear any legacy demo cookie if present.
  res.cookies.delete('quiz_host_demo');
  return res;
}
