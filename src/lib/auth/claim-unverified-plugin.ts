import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import {
  CLAIMABLE_OAUTH_PROVIDER_IDS,
  completeClaimAfterOAuthUser,
  enterClaimAls,
  oauthEmailIsVerified,
  parkedClaimEmailFromAls,
  parkUnverifiedPasswordOnlyUser,
  restoreParkedUnverifiedUser,
  type ClaimAdapter,
} from "./claim-unverified-local";
import { reassignPlotlineUserRows } from "./claim-unverified-rows";

type UserInfoResult = {
  user?: { email?: string | null; emailVerified?: unknown };
} | null;

function wrapGetUserInfo<TArgs extends unknown[]>(
  original: (...args: TArgs) => Promise<UserInfoResult>,
  adapter: ClaimAdapter,
): (...args: TArgs) => Promise<UserInfoResult> {
  return async (...args: TArgs) => {
    const result = await original(...args);
    const user = result?.user;
    if (user?.email && oauthEmailIsVerified(user.emailVerified)) {
      const park = await parkUnverifiedPasswordOnlyUser(adapter, user.email);
      if (park) {
        const timer = setTimeout(() => {
          void restoreParkedUnverifiedUser(adapter, park.originalEmail);
        }, 30_000);
        timer.unref?.();
      }
    }
    return result;
  };
}

function isOAuthCallback(path?: string): boolean {
  if (!path) return false;
  return (
    path.startsWith("/callback/") || path.startsWith("/oauth2/callback/")
  );
}

async function finishClaim(
  adapter: ClaimAdapter,
  newUser: { id: string; email: string },
): Promise<void> {
  await completeClaimAfterOAuthUser(adapter, newUser, reassignPlotlineUserRows);
}

/**
 * Runs after genericOAuth registers Google/X so those providers' `getUserInfo`
 * can park an unverified password-only stub *before* Better Auth's fail-closed
 * linker returns `account_not_linked`. The gate parks from
 * `gate-session.server.ts` (it is not a social provider). The stub is deleted
 * only after the new provider user exists.
 */
export function claimUnverifiedLocalOnVerifiedOAuth(): BetterAuthPlugin {
  const claimable = new Set<string>(CLAIMABLE_OAUTH_PROVIDER_IDS);
  return {
    id: "claim-unverified-local-on-verified-oauth",
    init(ctx) {
      const adapter = ctx.internalAdapter as ClaimAdapter;
      for (const provider of ctx.socialProviders) {
        if (!claimable.has(provider.id)) continue;
        const originalGetUserInfo = provider.getUserInfo.bind(provider);
        provider.getUserInfo = wrapGetUserInfo(
          originalGetUserInfo,
          adapter,
        ) as typeof provider.getUserInfo;
        if (provider.getUserInfoFromIdToken) {
          const originalFromIdToken =
            provider.getUserInfoFromIdToken.bind(provider);
          provider.getUserInfoFromIdToken = wrapGetUserInfo(
            originalFromIdToken,
            adapter,
          ) as typeof provider.getUserInfoFromIdToken;
        }
      }
      return {
        options: {
          databaseHooks: {
            session: {
              create: {
                async after(session) {
                  const user = await ctx.internalAdapter.findUserById(
                    session.userId,
                  );
                  if (!user) return;
                  await finishClaim(adapter, user);
                },
              },
            },
          },
        },
      };
    },
    hooks: {
      before: [
        {
          matcher: (ctx: { path?: string }) => isOAuthCallback(ctx.path),
          handler: createAuthMiddleware(async () => {
            enterClaimAls();
          }),
        },
      ],
      after: [
        {
          matcher: (ctx: { path?: string }) => isOAuthCallback(ctx.path),
          handler: createAuthMiddleware(async (ctx) => {
            const adapter = ctx.context.internalAdapter as ClaimAdapter;
            const newUser = ctx.context.newSession?.user;
            if (newUser) {
              await finishClaim(adapter, newUser);
              return;
            }
            const email = parkedClaimEmailFromAls();
            if (email) await restoreParkedUnverifiedUser(adapter, email);
          }),
        },
      ],
    },
  };
}
