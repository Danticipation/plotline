/**
 * Local email/password sign-in (this app's Better Auth DB — not the broker).
 *
 * Off by default. To enable: set `emailAndPasswordEnabled` to `true` below,
 * then build sign-up / sign-in forms with `authClient.signUp.email` /
 * `authClient.signIn.email` from `@/lib/auth/client` (see the auth skill).
 *
 * Do NOT edit `server.ts` for this — that file is frozen pre-wired config.
 *
 * Security (no verification mailer): sign-up stores `emailVerified: false`. The
 * pre-wired `server.ts` must keep implicit account linking fail-closed
 * (`requireLocalEmailVerified: true`; Google/X not in `trustedProviders`) so an
 * attacker cannot attach a password onto a verified account, and cannot keep
 * password access after the victim signs in with OAuth. A verified Google/X
 * sign-in that matches an unverified password-only stub replaces that row
 * instead of returning `account_not_linked`. `npm test` enforces this via
 * `scripts/check-auth-account-linking.mjs`.
 */
export const emailAndPasswordEnabled = true;
