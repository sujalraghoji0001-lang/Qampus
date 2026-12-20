import { cookies, headers } from 'next/headers';
import { auth } from '@/lib/auth';

export async function getAuthenticatedHostId(): Promise<string | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session?.user?.id) return session.user.id;
  } catch {
    // Better Auth DB not wired locally; fall back to explicit dev session cookie
  }
  const cookieStore = await cookies();
  return cookieStore.get('quiz_host_demo')?.value ?? null;
}
