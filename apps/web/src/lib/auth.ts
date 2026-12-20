import { betterAuth } from 'better-auth';
import { oneTimeToken } from 'better-auth/plugins';

/**
 * Host-Only Authentication via Better Auth.
 * - Enables Google OAuth ONLY (socialProviders.google).
 * - Enables oneTimeToken() plugin for cross-service Socket.IO handshakes.
 * - Zero unnecessary plugins enabled.
 * - Participants NEVER authenticate through Better Auth.
 */
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  secret: process.env.BETTER_AUTH_SECRET ?? 'dev-better-auth-secret-replace-in-production-32chars',
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? 'not-configured',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? 'not-configured',
    },
  },
  plugins: [
    oneTimeToken({
      expiresIn: 3, // 3-minute default single-use expiry
    }),
  ],
});
