import { createFileRoute } from "@tanstack/react-router";

/**
 * Better Auth HTTP entry. Dynamic-import the server handler so the client
 * route tree does not pull `auth/server` (pg, AsyncLocalStorage) into the
 * browser bundle — that crash left "Open the lot" unable to leave setup.
 */
async function handleAuth(request: Request) {
  const { handleAuthRequest } = await import("@/lib/auth/handle-auth-request.server");
  return handleAuthRequest(request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleAuth(request),
      POST: ({ request }) => handleAuth(request),
    },
  },
});
