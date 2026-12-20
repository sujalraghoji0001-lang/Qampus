'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

export default function HostLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setLoading(true);
    setError(null);
    const res = await fetch('/api/host/demo-login', { method: 'POST' });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? 'Could not sign in.');
      setLoading(false);
      return;
    }
    router.push('/host');
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="editorial-card rounded-xl p-8 max-w-md w-full">
        <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#B4831D] mb-2">
          Host Login
        </p>
        <h1 className="font-display text-3xl mb-3">Welcome back</h1>
        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mb-6">
          Sign in to host an Arena, make a form, or run a poll. Participants don&apos;t need an account to join.
        </p>

        <ClassicButton variant="primary" size="lg" className="w-full" loading={loading} onClick={handleLogin}>
          Sign in as Host
        </ClassicButton>

        {error && <p className="mt-4 text-xs text-[#9B2226] font-medium">{error}</p>}

        <div className="mt-6 pt-4 border-t editorial-rule text-center">
          <Link href="/" className="text-xs text-[#1B4332] hover:underline">
            ← Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
