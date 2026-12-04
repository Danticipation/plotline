/**
 * Email/password sign-up stores `emailVerified: false` (no mailer). Fail-closed
 * implicit linking then returns `account_not_linked` for every later Google, X,
 * or gate sign-in on that address — including the real owner.
 *
 * When a *verified* Google, X, or gate identity matches an unverified
 * password-only local user, park that stub's email so the provider can create
 * a new user, then move lots / shares / Ask usage onto the new id and delete
 * the old row (and its password). If sign-in does not finish, the parked email
 * is restored and lots stay. Verified local users stay fail-closed: Google/X
 * are not trusted providers and must not implicitly attach onto an
 * already-verified account.
 */
import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { AsyncLocalStorage } from "node:async_hooks";

/** Better Auth's provider id for email/password credentials. */
export const PASSWORD_PROVIDER_ID = "credential";

/** Google, X, and the gate — not a trustedProviders list. */
export const CLAIMABLE_OAUTH_PROVIDER_IDS = [
  "grok-google",
  "grok-x",
  "grok-gate",
] as const;

export type ClaimableAccount = { id: string; providerId: string };
export type ClaimableUser = { id: string; emailVerified: boolean };

export type ClaimAdapter = {
  findUserByEmail: (
    email: string,
    options?: { includeAccounts: boolean },
  ) => Promise<{ user: ClaimableUser; accounts: ClaimableAccount[] } | null>;
  updateUser: (
    userId: string,
    data: { email?: string },
  ) => Promise<unknown>;
  deleteUser: (userId: string) => Promise<void>;
};

export type ParkedClaim = {
  oldUserId: string;
  originalEmail: string;
  parkedEmail: string;
};

type ClaimStore = { park?: ParkedClaim };

const PARKED_CLAIM_KEY = "__plotlineParkedClaim";

type ContextWithPark = {
  [PARKED_CLAIM_KEY]?: ParkedClaim;
};

const claimAls = new AsyncLocalStorage<ClaimStore>();
const inflightByEmail = new Map<string, ParkedClaim>();
const inflightByUserId = new Map<string, ParkedClaim>();
const restoreTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function oauthEmailIsVerified(emailVerified: unknown): boolean {
  return emailVerified === true || emailVerified === "true";
}

export function parkedEmailFor(userId: string): string {
  return `unverified-claim.${userId}@invalid.local`;
}

/**
 * True when the local row is an unverified password-only occupancy: no other
 * identity is attached, so replacing it cannot unlink Google, X, or the gate.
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

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function stashPark(park: ParkedClaim): void {
  inflightByEmail.set(park.originalEmail, park);
  inflightByUserId.set(park.oldUserId, park);
  const store = claimAls.getStore();
  if (store) store.park = park;
  const endpoint = tryGetCurrentAuthEndpointContext();
  if (endpoint?.context) {
    (endpoint.context as ContextWithPark)[PARKED_CLAIM_KEY] = park;
  }
}

function forgetPark(park: ParkedClaim): void {
  inflightByEmail.delete(park.originalEmail);
  inflightByUserId.delete(park.oldUserId);
  cancelParkRestore(park.oldUserId);
  const store = claimAls.getStore();
  if (store?.park?.oldUserId === park.oldUserId) store.park = undefined;
  const endpoint = tryGetCurrentAuthEndpointContext();
  if (endpoint?.context) {
    const ctx = endpoint.context as ContextWithPark;
    if (ctx[PARKED_CLAIM_KEY]?.oldUserId === park.oldUserId) {
      ctx[PARKED_CLAIM_KEY] = undefined;
    }
  }
}

export function cancelParkRestore(oldUserId: string): void {
  const timer = restoreTimers.get(oldUserId);
  if (!timer) return;
  clearTimeout(timer);
  restoreTimers.delete(oldUserId);
}

export function scheduleParkRestore(
  adapter: ClaimAdapter,
  oldUserId: string,
): void {
  cancelParkRestore(oldUserId);
  const timer = setTimeout(() => {
    restoreTimers.delete(oldUserId);
    void restoreParkedUnverifiedUser(adapter, oldUserId);
  }, 30_000);
  restoreTimers.set(oldUserId, timer);
}

export function parkedClaimFromContext(ctx?: {
  context?: unknown;
}): ParkedClaim | undefined {
  const fromArg = (ctx?.context as ContextWithPark | undefined)?.[
    PARKED_CLAIM_KEY
  ];
  if (fromArg) return fromArg;
  const endpoint = tryGetCurrentAuthEndpointContext();
  const fromEndpoint = (endpoint?.context as ContextWithPark | undefined)?.[
    PARKED_CLAIM_KEY
  ];
  if (fromEndpoint) return fromEndpoint;
  return claimAls.getStore()?.park;
}

/** Frees `user.email` without deleting the row, so OAuth can create a new user. */
export async function parkUnverifiedPasswordOnlyUser(
  adapter: ClaimAdapter,
  email: string,
): Promise<ParkedClaim | null> {
  const originalEmail = normalizeEmail(email);
  const match = await adapter.findUserByEmail(originalEmail, {
    includeAccounts: true,
  });
  if (!match) return null;
  if (
    !shouldReplaceUnverifiedLocalUser({
      localEmailVerified: match.user.emailVerified,
      accounts: match.accounts,
    })
  ) {
    return null;
  }
  const parkedEmail = parkedEmailFor(match.user.id);
  await adapter.updateUser(match.user.id, { email: parkedEmail });
  const park: ParkedClaim = {
    oldUserId: match.user.id,
    originalEmail,
    parkedEmail,
  };
  stashPark(park);
  return park;
}

export function enterClaimAls(): void {
  claimAls.enterWith({});
}

/**
 * Runs only after the verified provider user row exists. Moves app data, then
 * deletes the parked password-only user (credential account goes with it).
 */
export async function completeClaimAfterOAuthUser(
  adapter: ClaimAdapter,
  newUser: { id: string; email: string },
  reassign: (fromUserId: string, toUserId: string) => Promise<void>,
): Promise<"completed" | "skipped"> {
  const email = normalizeEmail(newUser.email);
  const park =
    inflightByEmail.get(email) ??
    parkedClaimFromContext() ??
    inflightByUserId.get(newUser.id);
  if (!park || park.originalEmail !== email) return "skipped";
  if (park.oldUserId === newUser.id) {
    forgetPark(park);
    return "skipped";
  }
  await reassign(park.oldUserId, newUser.id);
  await adapter.deleteUser(park.oldUserId);
  forgetPark(park);
  return "completed";
}

/** OAuth did not finish: put the original email back and keep lots. */
export async function restoreParkedUnverifiedUser(
  adapter: ClaimAdapter,
  oldUserId: string,
): Promise<"restored" | "skipped"> {
  const park = inflightByUserId.get(oldUserId);
  if (!park || park.oldUserId !== oldUserId) return "skipped";
  await adapter.updateUser(park.oldUserId, { email: park.originalEmail });
  forgetPark(park);
  return "restored";
}

export function clearInflightClaimsForTests(): void {
  for (const timer of restoreTimers.values()) clearTimeout(timer);
  restoreTimers.clear();
  inflightByEmail.clear();
  inflightByUserId.clear();
}
