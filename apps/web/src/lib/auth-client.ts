'use client';

import { createAuthClient } from 'better-auth/react';

/**
 * Client-side Better Auth helper for Google-only Host sign-in / sign-out.
 * Never used for participants.
 */
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : undefined,
});
