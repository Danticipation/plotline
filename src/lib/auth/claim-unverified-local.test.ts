import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  CLAIMABLE_OAUTH_PROVIDER_IDS,
  PASSWORD_PROVIDER_ID,
  clearInflightClaimsForTests,
  completeClaimAfterOAuthUser,
  oauthEmailIsVerified,
  parkedEmailFor,
  parkUnverifiedPasswordOnlyUser,
  restoreParkedUnverifiedUser,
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

describe("park, complete, restore", () => {
  type FakeUser = ClaimableUser & { email: string };

  function fakeAdapter(opts: {
    user?: FakeUser;
    accounts?: ClaimableAccount[];
  }): ClaimAdapter & {
    deleted: string[];
    emails: Record<string, string>;
  } {
    const deleted: string[] = [];
    const emails: Record<string, string> = {};
    if (opts.user) emails[opts.user.id] = opts.user.email;
    let current = opts.user;
    return {
      deleted,
      emails,
      async findUserByEmail(email) {
        if (!current || deleted.includes(current.id)) return null;
        if (emails[current.id] !== email.toLowerCase()) return null;
        return { user: current, accounts: opts.accounts ?? [] };
      },
      async updateUser(userId, data) {
        if (data.email) emails[userId] = data.email.toLowerCase();
      },
      async deleteUser(userId) {
        deleted.push(userId);
      },
    };
  }

  beforeEach(() => {
    clearInflightClaimsForTests();
  });

  it("parks the unverified password-only email without deleting", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: false, email: "owner@example.com" },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    const park = await parkUnverifiedPasswordOnlyUser(
      adapter,
      "Owner@Example.com",
    );
    assert.ok(park);
    assert.equal(park.oldUserId, "u-1");
    assert.equal(adapter.emails["u-1"], parkedEmailFor("u-1"));
    assert.deepEqual(adapter.deleted, []);
  });

  it("does not park a verified local user", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: true, email: "owner@example.com" },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    assert.equal(
      await parkUnverifiedPasswordOnlyUser(adapter, "owner@example.com"),
      null,
    );
    assert.equal(adapter.emails["u-1"], "owner@example.com");
    assert.deepEqual(adapter.deleted, []);
  });

  it("does not park when Google or the gate is already linked", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: false, email: "owner@example.com" },
      accounts: [
        { id: "a-1", providerId: PASSWORD_PROVIDER_ID },
        { id: "a-2", providerId: "grok-x" },
      ],
    });
    assert.equal(
      await parkUnverifiedPasswordOnlyUser(adapter, "owner@example.com"),
      null,
    );
    assert.deepEqual(adapter.deleted, []);
  });

  it("moves app rows to the new OAuth user then deletes the old password user", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-old", emailVerified: false, email: "owner@example.com" },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    assert.ok(
      await parkUnverifiedPasswordOnlyUser(adapter, "owner@example.com"),
    );
    const moved: Array<[string, string]> = [];
    assert.equal(
      await completeClaimAfterOAuthUser(
        adapter,
        { id: "u-new", email: "owner@example.com" },
        async (fromUserId, toUserId) => {
          moved.push([fromUserId, toUserId]);
        },
      ),
      "completed",
    );
    assert.deepEqual(moved, [["u-old", "u-new"]]);
    assert.deepEqual(adapter.deleted, ["u-old"]);
  });

  it("restores the parked email when OAuth does not finish", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: false, email: "owner@example.com" },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    assert.ok(
      await parkUnverifiedPasswordOnlyUser(adapter, "owner@example.com"),
    );
    assert.equal(
      await restoreParkedUnverifiedUser(adapter, "owner@example.com"),
      "restored",
    );
    assert.equal(adapter.emails["u-1"], "owner@example.com");
    assert.deepEqual(adapter.deleted, []);
  });

  it("does not complete onto a verified local user that was never parked", async () => {
    const adapter = fakeAdapter({
      user: { id: "u-1", emailVerified: true, email: "owner@example.com" },
      accounts: [{ id: "a-1", providerId: PASSWORD_PROVIDER_ID }],
    });
    assert.equal(
      await completeClaimAfterOAuthUser(
        adapter,
        {
          id: "u-new",
          email: "owner@example.com",
        },
        async () => {
          throw new Error("must not reassign");
        },
      ),
      "skipped",
    );
    assert.deepEqual(adapter.deleted, []);
  });
});

describe("CLAIMABLE_OAUTH_PROVIDER_IDS", () => {
  it("covers Google, X, and the gate", () => {
    assert.deepEqual(
      [...CLAIMABLE_OAUTH_PROVIDER_IDS],
      [
        ...GROK_PROVIDERS.map((provider) => provider.providerId),
        "grok-gate",
      ],
    );
  });
});
