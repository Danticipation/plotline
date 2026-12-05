import { createFileRoute } from "@tanstack/react-router";

/**
 * Better Auth HTTP entry. The handler import must live inside `server.handlers`
 * so the client compiler can drop it with that block. A sibling helper stays
 * in the browser graph and pulls the Node auth runtime into the lot page.
 */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleAuthRequest } = await import("@/lib/auth/handle-auth-request.server");
        return handleAuthRequest(request);
      },
      POST: async ({ request }) => {
        const { handleAuthRequest } = await import("@/lib/auth/handle-auth-request.server");
        return handleAuthRequest(request);
      },
    },
  },
});
