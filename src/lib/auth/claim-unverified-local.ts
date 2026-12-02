/**
 * Email/password sign-up stores `emailVerified: false` (no mailer). Fail-closed
 * implicit linking then returns `account_not_linked` for every later Google, X,
 * or gate sign-in on that address — including the real owner.
 *
 * When a *verified* Google or X identity matches an unverified local user who
 * has only a password credential, replace that stub so the owner can sign in.
 * Verified local users stay fail-closed: Google/X are not trusted providers
 * and must not implicitly attach onto an already-verified account.
 */
import type { BetterAuthPlugin } from "better-auth";

/** Better Auth's provider id for email/password credentials. */
export const PASSWORD_PROVIDER_ID = "credential";

/** Google and X only — not the gate, and not a trustedProviders list. */
export const CLAIMABLE_OAUTH_PROVIDER_IDS = ["grok-google", "grok-x"] as const;

export type ClaimableAccount = { id: string; providerId: string };
export type ClaimableUser = { id: string; emailVerified: boolean };

export type ClaimAdapter = {
  findUserByEmail: (
    email: string,
    options?: { includeAccounts: boolean },
  ) => Promise<{ user: ClaimableUser; accounts: ClaimableAccount[] } | null>;
  deleteUser: (userId: string) => Promise<void>;
};

type OAuthUserInfo = {
  email?: string | null;
  emailVerified?: unknown;
};

type UserInfoResult = { user?: OAuthUserInfo } | null;

export function oauthEmailIsVerified(emailVerified: unknown): boolean {
  return emailVerified === true || emailVerified === "true";
}

/**
 * True when the local row is an unverified password-only occupancy: no other
 * identity is attached, so deleting it cannot unlink Google, X, or the gate.
 */
export function shouldReplaceUnverifiedLocalUser(input: {
  localEmailVerified: boolean;
  accounts: readonly { providerId: string }[];
}): boolean {
  if (input.localEmailVerified) return false;
  if (input.accounts.length === 0) return false;
  return input.accounts.every(
    (account) => account.providerId === PASSWORD_PROVIDER_ID,
  );
}

export async function replaceUnverifiedPasswordOnlyUser(
  adapter: ClaimAdapter,
  email: string,
): Promise<"replaced" | "skipped"> {
  const match = await adapter.findUserByEmail(email.toLowerCase(), {
    includeAccounts: true,
  });
  if (!match) return "skipped";
  if (
    !shouldReplaceUnverifiedLocalUser({
      localEmailVerified: match.user.emailVerified,
      accounts: match.accounts,
    })
  ) {
    return "skipped";
  }
  await adapter.deleteUser(match.user.id);
  return "replaced";
}

function wrapGetUserInfo<TArgs extends unknown[]>(
  original: (...args: TArgs) => Promise<UserInfoResult>,
  adapter: ClaimAdapter,
): (...args: TArgs) => Promise<UserInfoResult> {
  return async (...args: TArgs) => {
    const result = await original(...args);
    const user = result?.user;
    if (
      user?.email &&
      oauthEmailIsVerified(user.emailVerified)
    ) {
      await replaceUnverifiedPasswordOnlyUser(adapter, user.email);
    }
    return result;
  };
}

/**
 * Runs after genericOAuth registers Google/X so those providers' `getUserInfo`
 * can replace an unverified password-only stub *before* Better Auth's
 * fail-closed linker returns `account_not_linked`.
 */
export function claimUnverifiedLocalOnVerifiedOAuth(): BetterAuthPlugin {
  const claimable = new Set<string>(CLAIMABLE_OAUTH_PROVIDER_IDS);
  return {
    id: "claim-unverified-local-on-verified-oauth",
    init(ctx) {
      for (const provider of ctx.socialProviders) {
        if (!claimable.has(provider.id)) continue;
        const originalGetUserInfo = provider.getUserInfo.bind(provider);
        provider.getUserInfo = wrapGetUserInfo(
          originalGetUserInfo,
          ctx.internalAdapter,
        ) as typeof provider.getUserInfo;
        if (provider.getUserInfoFromIdToken) {
          const originalFromIdToken =
            provider.getUserInfoFromIdToken.bind(provider);
          provider.getUserInfoFromIdToken = wrapGetUserInfo(
            originalFromIdToken,
            ctx.internalAdapter,
          ) as typeof provider.getUserInfoFromIdToken;
        }
      }
    },
  };
}
