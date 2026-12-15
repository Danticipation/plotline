# Plotline

Measured landscape plans. Draw a lot, drop plants at their real mature size, and get a straight **yes**, **marginal**, or **no** for that climate and that spot.

The plan is a top-down drawing. North points up by default, but Lot settings can rotate it to point right, down, or left on the plan; the compass, shade rules, and 3D sun follow. Circles are mature spread, not nursery pots, so a tree that will hit the eaves or the property line shows up before anyone digs.

## What you can do

- Set a lot by name, size (feet or meters), soil, and city. Location can come from the browser and snaps to the nearest catalog city.
- Start from a typical house, beds, and lawn, or draw your own.
- Draw **beds**, **lawn**, **patio**, **path**, **water**, **driveway**, **gravel**, and buildings (**house**, **shop**, **shed**). Drag to move and resize them, or type exact numbers: lot width/depth in Lot settings, and width/depth/wall height for any selected spot in the inspector. The north side of a house is treated as shade.
- Browse 136 plants (trees, evergreens, shrubs, flowers, grasses, groundcovers, edibles). The rail is sorted by whether they belong in this climate.
- Tap a plant to drop it in the best open spot, or drag it onto the plan. Positions snap to half a foot.
- Open the **View** to see the same planting as an elevation, or as a 3D yard with textured buildings and billboard plants. The camera, if you allow it, sits behind the elevation so you can stand in the yard and compare.
- Set a total budget in **Lot**, plus optional separate caps for landscape (plants) and hardscape. The bar estimates both on the device, with a meter per cap you set.
- **Ask Plotline** for a short written layout and up to four suggested placements. Suggestions are re-checked against the yes/no rules before you see them, and applying them also removes plants flagged as **No**. The instant yes/no does not depend on that.
- **Design my whole yard** (in the Ask panel or the inspector) opens a questionnaire — style, maintenance, priorities, notes — and the assistant designs a layout within your budget caps. This is a Pro-gated feature; see the gate note under [Ask](#ask).

Sign in (Google, X, or email) to sync **one cloud lot** across devices — it autosaves as you edit. Guests still use `plotline.v1` in the browser. In **Lot** settings you can switch, create, rename, or delete saved lots, export a PNG or JSON backup, import a backup, and copy a **read-only share link** (`/s/...`).

## How a verdict is decided

Each plant has a USDA zone range, a sun preference, a water need, a mature height and spread, and climate notes (`avoid` is a hard no, `caution` is marginal). The lot has a city (climate, rainfall, default zone), an optional zone override, and a soil.

A placement is refused or marked marginal when, among other checks:

- the climate or zone is wrong for the species
- the spot’s sun does not match what the plant wants (full sun, part shade, or shade; a band just north of a house counts as shade)
- the trunk is on a house, patio, path, driveway, gravel, or water
- the mature canopy does not fit the lot, crosses the property line, or sits too close to a building or another woody plant
- a dry plant and a thirsty plant share a bed, or a low-water plant is asked to live in clay (or a thirsty one in sand)

The inspector states the reason in one sentence. The catalog and the rules live in code, not in a model: [`src/lib/plants.ts`](src/lib/plants.ts), [`src/lib/climate.ts`](src/lib/climate.ts), and [`src/lib/advice.ts`](src/lib/advice.ts).

## Ask

**Ask** sends the current lot (place, zone, soil, spots, and what is already planted) to the assistant and returns a short summary plus at most four moves. Every suggested placement is re-checked against the instant yes/no rules (after plants flagged **No** are removed) and nudged to the nearest valid spot if needed; suggestions that still fail are dropped. The instant verdict under each plant never depends on the assistant.

The assistant runs on a local Ollama model by default, at no cost:

```bash
# .env.local (gitignored, local dev only)
OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
OLLAMA_MODEL=llama3.1:8b
ASK_DAILY_LIMIT=10
BUDGET_ASK_ENABLED=true
```

If `XAI_API_KEY` is set in the server environment, the xAI API is used instead (`grok-4.5`, override with `XAI_MODEL`). `ASSISTANT_PROVIDER=ollama|xai` forces either path. Settings are read from the process environment first, then `.env.local` — restart the dev server after changing them. Signed-in free accounts get **3 Ask requests per day** by default (override with `ASK_DAILY_LIMIT`); failed requests are refunded. **Design my whole yard** uses the same assistant and is gated as a Pro feature behind `BUDGET_ASK_ENABLED` until real subscriptions ship.

## Cities and plants

Thirty-one cities, weighted toward the West but including desert, humid, continental, and tropical climates. Adding a city is a row in `PLACES`. Adding a plant is a row in `data/plants.v1.json` with zone bounds, sun, water, size, and any climate to avoid.

## Stack

- [React 19](https://react.dev/) and [TanStack Start](https://tanstack.com/start) (file routes, Vite)
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Zustand](https://github.com/pmndrs/zustand) with `persist` for the lot
- Canvas for the plan ([`src/lib/plan-draw.ts`](src/lib/plan-draw.ts)) and the elevation ([`src/lib/elevation.ts`](src/lib/elevation.ts))
- [Three.js](https://threejs.org/) for the 3D yard (billboard plants, procedural structures)
- Better Auth for sign-in; lots sync to Postgres (`DATABASE_URL`), with a persistent local PGlite fallback when unset

## Develop

Node 22.

```bash
npm install
npm run dev
```

The dev server listens on port **8080**.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Production build, then database migrations if a database is configured |
| `npm run plants:import` | Validate `data/plants.v1.json` and regenerate `src/lib/plants.generated.ts` |
| `npm run typecheck` | Regenerates the plant catalog, then `tsc --noEmit` |
| `npm test` | Script and library tests |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the production build |

Plant rows live in `data/plants.v1.json`. Edit that file and run `npm run plants:import` (or `npm run typecheck`, which imports first). Do not hand-edit `src/lib/plants.generated.ts`. Optional climate tags expand into avoid/caution; an explicit note on the row wins.

Guests can plan with no database. Locally, accounts and lots persist in an embedded PGlite database under `.pglite/` (gitignored) when `DATABASE_URL` is unset; deployed, set `DATABASE_URL` (Postgres) for sign-in, cloud lots, Ask quota, and share links.

### Layout

```text
src/routes/            app shell and the home route
src/components/        studio, plan canvas, plant rail, inspector, setup, ask, view
src/lib/plants.ts      catalog API (`getPlant`, labels); the list is generated
data/plants.v1.json    plant catalog source of truth
src/lib/climate.ts     cities, zones, climate labels
src/lib/advice.ts      yes / marginal / no
src/lib/advise.functions.ts   Ask (server)
src/lib/budget-advise.functions.ts   Design within budget (server)
src/lib/assistant-key.server.ts   assistant provider settings (Ollama / xAI)
src/lib/orientation.ts north direction + rotated sun/shade helpers
src/lib/store.ts       lot state, localStorage key plotline.v1
src/lib/plan-draw.ts   top-down drawing
src/lib/elevation.ts   standing view
src/lib/yard-preview-3d.ts   3D yard scene
src/lib/yard-preview-structures.ts   houses, shops, sheds
```

## Deploy

The production target is Vercel. For Ask, either set `XAI_API_KEY` (server-only; never a `VITE_` variable) or point `OLLAMA_BASE_URL` at a reachable Ollama instance. Set `DATABASE_URL` for persistent accounts and cloud lots; without it the app falls back to the embedded PGlite database.
