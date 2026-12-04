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
 * password access after the victim signs in with OAuth. A verified Google, X,
 * or gate sign-in that matches an unverified password-only stub creates the
 * provider user first, then moves lots onto that id and deletes the stub — it
 * does not return `account_not_linked`, and it does not delete the stub if
 * sign-in does not finish. `npm test` enforces this via
 * `scripts/check-auth-account-linking.mjs`.
 */
export const emailAndPasswordEnabled = true;
