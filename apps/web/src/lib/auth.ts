import { betterAuth } from 'better-auth';
import { oneTimeToken } from 'better-auth/plugins';

const PLACEHOLDER_VALUES = new Set(['', 'not-configured', 'your-google-oauth-client-id.apps.googleusercontent.com', 'your-google-oauth-client-secret']);

export function isGoogleOAuthConfigured(): boolean {
  const clientId = (process.env.GOOGLE_CLIENT_ID ?? '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? '').trim();
  return !PLACEHOLDER_VALUES.has(clientId) && !PLACEHOLDER_VALUES.has(clientSecret);
}

/**
 * Host-Only Authentication via Better Auth.
 * - Enables Google OAuth ONLY (socialProviders.google).
 * - Enables oneTimeToken() plugin for cross-service Socket.IO handshakes.
 * - Participants NEVER authenticate through Better Auth.
 * - Demo/bypass host login is strictly disabled.
 */
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  secret: process.env.BETTER_AUTH_SECRET ?? 'dev-better-auth-secret-replace-in-production-32chars',
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? 'not-configured',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? 'not-configured',
      prompt: 'select_account',
    },
  },
  plugins: [
    oneTimeToken({
      expiresIn: 3, // 3-minute default single-use expiry
    }),
  ],
});
