import { NextResponse } from 'next/server';
import { getAuthenticatedHost } from '@/lib/host-auth';
import {
  getHostLogsRootDir,
  getHostLogsSubdomainUrl,
  getHostProfile,
  readHostAuditLogs,
} from '@/lib/host-logs';

export async function GET(request: Request) {
  const host = await getAuthenticatedHost();
  if (!host) {
    return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });
  }

  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50;

  const profile = getHostProfile(host.id);
  const logs = readHostAuditLogs(host.id, limit);

  return NextResponse.json(
    {
      host: {
        id: host.id,
        email: host.email,
        name: host.name,
        image: host.image,
        profile,
      },
      storage: {
        mode: getHostLogsSubdomainUrl() ? 'server-root+subdomain' : 'server-root',
        directoryName: getHostLogsRootDir().split(/[\\/]/).slice(-2).join('/'),
        subdomainUrl: getHostLogsSubdomainUrl(),
      },
      logs,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  );
}
