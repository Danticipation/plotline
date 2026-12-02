import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLAIMABLE_OAUTH_PROVIDER_IDS,
  PASSWORD_PROVIDER_ID,
  oauthEmailIsVerified,
  replaceUnverifiedPasswordOnlyUser,
  shouldReplaceUnverifiedLocalUser,
  type ClaimAdapter,
  type ClaimableAccount,
  type ClaimableUser,
} from "./claim-unverified-local.ts";
import { GROK_PROVIDERS } from "./providers.ts";

describe("shouldReplaceUnverifiedLocalUser", () => {
  it("replaces an unverified password-only occupancy", () => {
    assert.equal(
      shouldReplaceUnverifiedLocalUser({
        localEmailVerified: false,
        accounts: [{ providerId: PASSWORD_PROVIDER_ID }],
      }),
      true,
    );
  });

  it("does not replace a verified local user", () => {
    assert.equal(
      shouldReplaceUnverifiedLocalUser({
        localEmailVerified: true,
        accounts: [{ providerId: PASSWORD_PROVIDER_ID }],
      }),
      false,
    );
  });

  it("does not replace when another identity is already attached", () => {
    assert.equal(
      shouldReplaceUnverifiedLocalUser({
        localEmailVerified: false,
        accounts: [
          { providerId: PASSWORD_PROVIDER_ID },
          { providerId: "grok-google" },
        ],
      }),
      false,
    );
    assert.equal(
      shouldReplaceUnverifiedLocalUser({
        localEmailVerified: false,
        accounts: [{ providerId: "grok-gate" }],
      }),
      false,
    );
  });

  it("does not replace a user with no identities", () => {
    assert.equal(
      shouldReplaceUnverifiedLocalUser({
        localEmailVerified: false,
        accounts: [],
      }),
      false,
    );
  });
});

describe("oauthEmailIsVerified", () => {
  it("accepts boolean and string true from the provider", () => {
    assert.equal(oauthEmailIsVerified(true), true);
    assert.equal(oauthEmailIsVerified("true"), true);
    assert.equal(oauthEmailIsVerified(false), false);
    assert.equal(oauthEmailIsVerified("false"), false);
    assert.equal(oauthEmailIsVerified(undefined), false);
  });
});

describe("replaceUnverifiedPasswordOnlyUser", () => {
  function fakeAdapter(opts: {
    user?: ClaimableUser;
    accounts?: ClaimableAccount[];
  }): ClaimAdapter & { deleted: string[] } {
    const deleted: string[] = [];
    return {
      deleted,
      async findUserByEmail() {
        if (!opts.user) return null;
        return { user: opts.user, accounts: opts.accounts ?? [] };
      },
      async deleteUser(userId) {
        deleted.push(userId);
      },
    };
  }

  it("deletes the unverified password-only row", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: false },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    assert.equal(
      await replaceUnverifiedPasswordOnlyUser(adapter, "Owner@Example.com"),
      "replaced",
    );
    assert.deepEqual(adapter.deleted, ["u-1"]);
  });

  it("does not delete a verified local user", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: true },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    assert.equal(
      await replaceUnverifiedPasswordOnlyUser(adapter, "owner@example.com"),
      "skipped",
    );
    assert.deepEqual(adapter.deleted, []);
  });

  it("does not delete when Google or the gate is already linked", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: false },
      accounts: [
        { id: "a-1", providerId: PASSWORD_PROVIDER_ID },
        { id: "a-2", providerId: "grok-x" },
      ],
    });
    assert.equal(
      await replaceUnverifiedPasswordOnlyUser(adapter, "owner@example.com"),
      "skipped",
    );
    assert.deepEqual(adapter.deleted, []);
  });
});

describe("CLAIMABLE_OAUTH_PROVIDER_IDS", () => {
  it("covers Google and X only", () => {
    assert.deepEqual(
      [...CLAIMABLE_OAUTH_PROVIDER_IDS],
      GROK_PROVIDERS.map((provider) => provider.providerId),
    );
  });
});
