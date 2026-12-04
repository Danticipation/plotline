import { Link } from "@tanstack/react-router";

export function AppNotFoundComponent() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-paper px-6 text-center text-ink">
      <h1 className="font-display text-3xl leading-none">That page is not here</h1>
      <p className="max-w-md text-sm text-muted">Plotline does not have this page. The lot is still on the home screen.</p>
      <Link to="/" className="mt-2 inline-flex h-11 items-center rounded-md bg-moss px-4 text-sm text-paper">
        Back to the lot
      </Link>
    </main>
  );
}
