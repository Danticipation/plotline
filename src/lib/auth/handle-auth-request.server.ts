import { auth } from "./server";

export function handleAuthRequest(request: Request) {
  return auth.handler(request);
}
