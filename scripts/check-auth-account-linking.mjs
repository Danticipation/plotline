#!/usr/bin/env node
/**
 * Guard against pre-registration account takeover when local email/password is on.
 *
 * Sign-up stores `emailVerified: false` (no mailer). Trusting Google/X for
 * implicit linking onto a verified local user lets an attacker keep password
 * access after the victim signs in with OAuth on the same email.
 *
 * Fail-closed linking also blocks the real owner when an attacker occupied
 * that address with `emailVerified: false`. Verified Google/X must replace
 * that password-only stub (`claimUnverifiedLocalOnVerifiedOAuth`).
 *
 * Run via `npm test` (see check-auth-account-linking.test.mjs). Exit 0 when
 * invariants hold, 1 when email/password is enabled without the linkage guard.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isMainModule, projectRoot } from "./with-app-env.mjs";

const root = projectRoot();

function readAuthFile(relativePath) {
  return readFileSync(join(root, relativePath), "utf8");
}

/**
 * @returns {{ ok: true, message: string } | { ok: false, message: string }}
 */
export function checkAuthAccountLinkingInvariant({
  emailPasswordSource = readAuthFile("src/lib/auth/email-password.ts"),
  serverSource = readAuthFile("src/lib/auth/server.ts"),
  claimSource = readAuthFile("src/lib/auth/claim-unverified-local.ts"),
} = {}) {
  const emailPasswordOn = /export\s+const\s+emailAndPasswordEnabled\s*=\s*true\b/.test(
    emailPasswordSource,
  );

  if (!emailPasswordOn) {
    return {
      ok: true,
      message: "[auth-account-linking] email/password off — linkage guard not required",
    };
  }

  const violations = [];

  if (/requireLocalEmailVerified:\s*false\b/.test(serverSource)) {
    violations.push("requireLocalEmailVerified must not be false when email/password is enabled");
  }
  if (!/requireLocalEmailVerified:\s*true\b/.test(serverSource)) {
    violations.push("requireLocalEmailVerified: true is required when email/password is enabled");
  }
  if (/\.\.\.GROK_PROVIDERS\b/.test(serverSource)) {
    violations.push("GROK_PROVIDERS must not appear in accountLinking.trustedProviders");
  }
  if (/trustedProviders:\s*\[[\s\S]*?grok-google|grok-x/.test(serverSource)) {
    violations.push("Google/X provider ids must not be trusted for implicit account linking");
  }
  if (!/claimUnverifiedLocalOnVerifiedOAuth\s*\(/.test(serverSource)) {
    violations.push(
      "claimUnverifiedLocalOnVerifiedOAuth() is required so verified Google/X/gate can replace an unverified password-only occupancy",
    );
  }
  if (!/CLAIMABLE_OAUTH_PROVIDER_IDS[\s\S]*grok-gate/.test(claimSource)) {
    violations.push(
      "CLAIMABLE_OAUTH_PROVIDER_IDS must include grok-gate so an unverified email stub cannot block the gate",
    );
  }

  if (violations.length > 0) {
    return {
      ok: false,
      message:
        "[auth-account-linking] unsafe with email/password enabled:\n" +
        violations.map((v) => `  - ${v}`).join("\n"),
    };
  }

  return {
    ok: true,
    message:
      "[auth-account-linking] email/password on with fail-closed implicit linking and unverified-stub replacement",
  };
}

async function main() {
  const result = checkAuthAccountLinkingInvariant();
  if (result.ok) {
    console.log(result.message);
    process.exit(0);
  }
  console.error(result.message);
  process.exit(1);
}

if (isMainModule(import.meta.url)) {
  await main();
}