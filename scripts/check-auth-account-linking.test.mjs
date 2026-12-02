import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAuthAccountLinkingInvariant } from "./check-auth-account-linking.mjs";

const SAFE_SERVER = `
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: [GATE_PROVIDER_ID],
      requireLocalEmailVerified: true,
    },
  },
  plugins: [
    claimUnverifiedLocalOnVerifiedOAuth(),
  ],
`;

const VULNERABLE_SERVER = `
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: [
        ...GROK_PROVIDERS.map((p) => p.providerId),
        GATE_PROVIDER_ID,
      ],
      requireLocalEmailVerified: false,
    },
  },
`;

test("passes with the shipped server config when email/password is on", () => {
  const result = checkAuthAccountLinkingInvariant();
  assert.equal(result.ok, true, result.message);
});

test("skips linkage checks when email/password is off", () => {
  const result = checkAuthAccountLinkingInvariant({
    emailPasswordSource: "export const emailAndPasswordEnabled = false;",
    serverSource: VULNERABLE_SERVER,
  });
  assert.equal(result.ok, true);
});

test("fails when fail-closed linking is on but unverified stubs are not replaced", () => {
  const result = checkAuthAccountLinkingInvariant({
    emailPasswordSource: "export const emailAndPasswordEnabled = true;",
    serverSource: `
      account: {
        accountLinking: {
          enabled: true,
          trustedProviders: [GATE_PROVIDER_ID],
          requireLocalEmailVerified: true,
        },
      },
    `,
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /claimUnverifiedLocalOnVerifiedOAuth/);
});

test("fails on the pre-fix trusted Google/X + unverified local pattern", () => {
  const result = checkAuthAccountLinkingInvariant({
    emailPasswordSource: "export const emailAndPasswordEnabled = true;",
    serverSource: VULNERABLE_SERVER,
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /requireLocalEmailVerified/);
  assert.match(result.message, /GROK_PROVIDERS/);
});

test("passes when email/password is on and linking is fail-closed", () => {
  const result = checkAuthAccountLinkingInvariant({
    emailPasswordSource: "export const emailAndPasswordEnabled = true;",
    serverSource: SAFE_SERVER,
    claimSource: `export const CLAIMABLE_OAUTH_PROVIDER_IDS = ["grok-google", "grok-x", "grok-gate"];`,
  });
  assert.equal(result.ok, true);
});

test("fails when grok-gate is not claimable", () => {
  const result = checkAuthAccountLinkingInvariant({
    emailPasswordSource: "export const emailAndPasswordEnabled = true;",
    serverSource: SAFE_SERVER,
    claimSource: `export const CLAIMABLE_OAUTH_PROVIDER_IDS = ["grok-google", "grok-x"];`,
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /grok-gate/);
});