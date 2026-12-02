import { Link, createFileRoute } from "@tanstack/react-router";
import { SharePlan } from "@/components/share-plan";
import { getPlace } from "@/lib/climate";
import { getSharedLot } from "@/lib/share.functions";

export const Route = createFileRoute("/s/$token")({
  loader: async ({ params }) => {
    const shared = await getSharedLot({ data: { token: params.token } });
    if (!shared) return null;
    return shared;
  },
  component: SharePage,
});

function SharePage() {
  const shared = Route.useLoaderData();
  const { token } = Route.useParams();

  if (!shared) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 p-6 text-ink">
        <h1 className="font-display text-4xl leading-none">Link expired</h1>
        <p className="text-sm text-muted">This share link is missing or no longer valid.</p>
        <Link to="/" className="text-sm text-moss underline-offset-2 hover:underline">
          Open Plotline
        </Link>
      </main>
    );
  }

  const place = getPlace(shared.payload.lot.placeId);
  return (
    <main className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="shrink-0 border-b border-line px-4 py-3">
        <p className="text-xs uppercase tracking-wide text-muted">Shared plan</p>
        <h1 className="font-display text-3xl leading-none">{shared.name}</h1>
        <p className="pt-1 text-sm text-muted">
          {place?.name ?? "Unknown city"} · Zone {shared.payload.lot.zoneOverride || place?.zone}
        </p>
        <p className="pt-2 text-xs text-muted">Read only · snapshot when the link was created</p>
      </header>
      <SharePlan lot={shared.payload.lot} unit={shared.payload.unit} />
      <footer className="shrink-0 border-t border-line px-4 py-3 text-center">
        <Link to="/" className="text-sm text-moss underline-offset-2 hover:underline">
          Plan your own lot
        </Link>
        <span className="sr-only"> {token}</span>
      </footer>
    </main>
  );
}