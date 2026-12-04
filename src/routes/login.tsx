import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { GROK_PROVIDERS, authClient, authEnabled, signIn } from "@/lib/auth/client";
import { emailAndPasswordEnabled } from "@/lib/auth/email-password";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onEmailSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!emailAndPasswordEnabled) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "sign-up") {
        const { error: signUpError } = await authClient.signUp.email({
          email,
          password,
          name: name.trim() || email.split("@")[0] || "Plotline",
        });
        if (signUpError) {
          setError(signUpError.message ?? "Sign up failed.");
          return;
        }
      } else {
        const { error: signInError } = await authClient.signIn.email({ email, password });
        if (signInError) {
          setError(signInError.message ?? "Sign in failed.");
          return;
        }
      }
      window.location.assign("/");
    } catch {
      setError("Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-paper p-6 text-ink">
      <div className="w-full max-w-sm space-y-4">
        <div className="space-y-2">
          <h1 className="font-display text-3xl leading-none">Sign in to Plotline</h1>
          <p className="text-sm text-muted">Save lots across devices. Ask up to 5 layouts a day on the free plan.</p>
        </div>
        {authEnabled ? (
          <>
            <div className="space-y-2">
              {GROK_PROVIDERS.map((p) => (
                <button
                  key={p.providerId}
                  type="button"
                  onClick={() => signIn(p.providerId, { callbackURL: "/" })}
                  className="w-full cursor-pointer rounded-md border border-line px-4 py-3 text-sm hover:bg-ink/5"
                >
                  Continue with {p.label}
                </button>
              ))}
            </div>
            {emailAndPasswordEnabled && (
              <>
                <p className="text-center text-xs text-muted">or use email</p>
                <form className="space-y-3" onSubmit={onEmailSubmit}>
                  {mode === "sign-up" && (
                    <label className="block text-sm">
                      Name
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss"
                        autoComplete="name"
                      />
                    </label>
                  )}
                  <label className="block text-sm">
                    Email
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss"
                      autoComplete="email"
                    />
                  </label>
                  <label className="block text-sm">
                    Password
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss"
                      autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                    />
                  </label>
                  {error && <p className="text-sm text-clay">{error}</p>}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-md bg-moss px-4 py-3 text-sm text-paper disabled:opacity-60"
                  >
                    {busy ? "Working…" : mode === "sign-up" ? "Create account" : "Sign in with email"}
                  </button>
                </form>
                <button
                  type="button"
                  className="w-full text-sm text-muted underline-offset-4 hover:underline"
                  onClick={() => {
                    setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                    setError("");
                  }}
                >
                  {mode === "sign-in" ? "Need an account? Sign up" : "Have an account? Sign in"}
                </button>
              </>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">Sign-in is disabled.</p>
        )}
        <Link to="/" className="block text-center text-sm text-muted underline-offset-4 hover:underline">
          Back to Plotline
        </Link>
      </div>
    </main>
  );
}