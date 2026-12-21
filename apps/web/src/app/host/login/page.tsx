'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authClient } from '@/lib/auth-client';
import { ClassicButton } from '@/components/ClassicButton';

export default function HostLoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/host/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { googleOAuthConfigured?: boolean; authenticated?: boolean } | null) => {
        if (d?.authenticated) {
          window.location.href = '/host';
          return;
        }
        setGoogleConfigured(Boolean(d?.googleOAuthConfigured));
      })
      .catch(() => setGoogleConfigured(false));
  }, []);

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams(window.location.search);
    const rawNext = params.get('next');
    const callbackURL = rawNext && rawNext.startsWith('/host') ? rawNext : '/host';

    const { error: authError } = await authClient.signIn.social({
      provider: 'google',
      callbackURL,
    });

    if (authError) {
      setError(authError.message ?? 'Google sign-in could not be started.');
      setLoading(false);
    }
  }

  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="editorial-card rounded-xl p-8 max-w-md w-full">
        <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--accent-brass-text)] mb-2">
          Host Login
        </p>
        <h1 className="font-display text-3xl mb-3">Sign in with Google</h1>
        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed mb-6">
          Hosts must sign in with a verified Google account to create or manage arenas, forms, and polls. Participants never need an account.
        </p>

        {googleConfigured === false && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-[#9B2226]/40 bg-[#9B2226]/5 px-4 py-3 text-xs text-[#9B2226] leading-relaxed"
          >
            Google OAuth is not configured on this server yet. Set{' '}
            <code className="font-mono-tabular">GOOGLE_CLIENT_ID</code> and{' '}
            <code className="font-mono-tabular">GOOGLE_CLIENT_SECRET</code> in your environment to enable host sign-in.
          </div>
        )}

        <ClassicButton
          variant="primary"
          size="lg"
          className="w-full"
          loading={loading}
          disabled={googleConfigured === false}
          onClick={handleGoogleLogin}
        >
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.4-1.64 4.1-5.51 4.1-3.32 0-6.03-2.75-6.03-6.13s2.71-6.13 6.03-6.13c1.89 0 3.16.81 3.88 1.5l2.65-2.55C16.99 3.01 14.81 2 12.17 2 6.64 2 2.17 6.47 2.17 12s4.47 10 10 10c5.77 0 9.6-4.05 9.6-9.76 0-.66-.07-1.15-.42-1.14Z"
            />
          </svg>
          Continue with Google
        </ClassicButton>

        {error && (
          <p role="alert" className="mt-4 text-xs text-[#9B2226] font-medium">
            {error}
          </p>
        )}

        <div className="mt-6 pt-4 border-t editorial-rule text-center">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-xs text-[#1B4332] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B4831D] rounded"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
