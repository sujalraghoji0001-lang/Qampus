import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { upsertHostProfile } from '@/lib/host-logs';

export interface AuthenticatedHost {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
}

/**
 * Validates the current host session strictly via Better Auth (Google OAuth).
 * Never accepts demo cookies or participant cookies.
 * Persists host profile metadata into server-root storage outside the web root.
 */
export async function getAuthenticatedHost(): Promise<AuthenticatedHost | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) return null;

    const host: AuthenticatedHost = {
      id: session.user.id,
      email: session.user.email ?? null,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
    };

    // Keep host info & sign-in record synced in server-root outside the web root.
    upsertHostProfile({
      id: host.id,
      email: host.email,
      name: host.name,
      image: host.image,
      isSignIn: false,
    });

    return host;
  } catch {
    return null;
  }
}

export async function getAuthenticatedHostId(): Promise<string | null> {
  const host = await getAuthenticatedHost();
  return host?.id ?? null;
}
