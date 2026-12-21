import { NextResponse } from 'next/server';
import { isGoogleOAuthConfigured } from '@/lib/auth';
import { getAuthenticatedHost } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';

export async function GET() {
  const host = await getAuthenticatedHost();
  return NextResponse.json(
    {
      authenticated: Boolean(host),
      googleOAuthConfigured: isGoogleOAuthConfigured(),
      host,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  );
}

export async function POST() {
  // Explicit audit event recorded right before client completes Better Auth sign-out.
  const host = await getAuthenticatedHost();
  if (host) {
    appendHostAuditLog({
      hostId: host.id,
      hostEmail: host.email,
      action: 'HOST_SIGN_OUT',
      resourceType: 'SESSION',
      summary: `Host signed out (${host.email ?? host.id})`,
    });
  }
  return NextResponse.json({ ok: true });
}
