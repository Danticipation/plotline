# PLOTLINE_BASELINE_AUDIT

Date: 2026-12-14
Branch: `fix/main-cleanup` (1 commit ahead of `main`)
Audit per: `PLOTLINE_MASTER_DEVELOPMENT_EXECUTION_PLAN.md` §3

## 1. What was inspected

- Working tree and Git state (branch, ahead/behind, untracked files).
- `package.json` scripts and dependencies.
- Source layout: `src/routes` (index, `__root`, `login`, `s.$token`, `api/auth/$.ts`), `src/components`, `src/lib`, `src/lib/*` modules.
- Plant catalog source `data/plants.v1.json` (136 plants) and generated `src/lib/plants.generated.ts`.
- Migrations: `migrations/0001_auth.sql`, `0002_plotline_lots.sql`, `0003_lot_shares.sql`, `0004_budget_ask_usage.sql`.
- README and the master plan.
- `PLOTLINE_MASTER_DEVELOPMENT_EXECUTION_PLAN.md` (read in full; this audit treats Phase Zero as source of truth).

## 2. Baseline results (commands run)

- `npm run typecheck` (plants:import + sync manifest + `tsc --noEmit`): **pass, 0 errors**.
- `npm test`: **98 pass, 0 fail** (26 suites).
- `npm run lint`: **fails** — 2 pre-existing errors, 7 warnings (listed in §6).
- `npm run build`: **pass** (rolldown emits `use client` preservation warnings; `db:migrate` step skipped because `DATABASE_URL` is not set).
- `git status --short`: untracked `PLOTLINE_MASTER_DEVELOPMENT_EXECUTION_PLAN.md`, `screenshots/gravel-3d.png`, `screenshots/gravel-plan.png`, `screenshots/north-right-after.png`, `screenshots/numeric-dimensions-after.png`, `screenshots/structures-before.png`.

## 3. Current architecture

- TanStack Start (file routes, Vite, Nitropack build to `.vercel/output`).
- React 19 + TypeScript (strict), Tailwind CSS 4, Zustand with `persist` for the lot (localStorage key `plotline.v1`, version 2 with migration for spot kinds).
- Server/client boundary: route modules under `src/routes`; server functions under `src/lib/*.functions.ts` (Ask, budget design, share/lot functions); data access via `src/lib/db.ts` (`getSql`, `ensureDbReady`) with PGlite fallback when `DATABASE_URL` is unset.
- Better Auth wired in `src/lib/auth/*` with routes `src/routes/login.tsx` and `src/routes/api/auth/$.ts`; server auth middleware/isolation helpers present.
- 3D: `src/lib/three.ts`, `src/lib/yard-preview-3d.ts`, `src/lib/yard-preview-plants.ts`, `src/lib/yard-preview-structures.ts`, billboard pipeline (`src/lib/yard-preview-billboards.ts`, texture cache/waits, manifest `src/lib/yard-preview-billboard-manifest.generated.ts`). Plant billboards are committed PNGs under `public/textures/trees/<slug>/billboard.png` plus `general`/`_default` fallbacks; 21 slugs.
- 2D plan drawing: `src/lib/plan-draw.ts`; elevation: `src/lib/elevation.ts`.
- Climate/site rules: `src/lib/climate.ts` (cities, zones), `src/lib/advice.ts` (Yes / Marginal / No verdicts, placement checks, lot review), placement math in `src/lib/place.ts`, orientation in `src/lib/orientation.ts`.
- AI/Ask: local Ollama or xAI (`src/lib/assistant-key.server.ts`), quota gating (`ask-quota.functions.ts`, `budget-trial.ts`), budget-gated "Design my whole yard".
- Sharing/export: PNG export (`src/lib/export-plan-png.ts`), JSON backup/import, share link route `s.$token`.
- Capacitor / RevenueCat: **not present in this working tree** (no `capacitor.config.ts`, no purchase files under `src`). Treat mobile billing as not implemented here.

## 4. Existing features and status

Implemented (verified by code and passing tests):
- Lot configuration: name, size (ft/m), soil, city (31 cities), zone override, north rotation, budget total/landscape/hardscape caps.
- Hardscape spots: beds, lawn, patio, path, water, driveway, gravel, buildings (house, shop, shed) with drag/resize and numeric edits.
- Plant catalog: 136 plants, rail with kind filters (trees, evergreens, shrubs, flowers, grasses, groundcovers, edibles); plant details from catalog data; placement snap to half a foot.
- Instant yes/marginal/no advice per plant and per lot (climate, sun, soil, water, canopy, conflicts with structures/other woody plants).
- Elevation view and 3D yard (billboard plants, textured structures, camera; orientation/shade follow north).
- Ask (Ollama/xAI) with daily limits; "Design my whole yard" gated behind budget flag.
- Sign-in (Better Auth providers + email/password when enabled) and one cloud lot autosave; guest mode uses `plotline.v1` localStorage.
- PNG export, JSON backup/import, share link.
- Undo/redo for design operations (add/move/remove plant, add/update/move/remove spot, setLotMeta, addPlacements, clearPlants) via store history stacks (`past`/`future` in `src/lib/store.ts`); history is excluded from persistence via `partialize`; `activeLotId` and `cloudSync` are kept, and lot switches (`applyServerLot`, `reset`) clear history; `configure` does not record history.

Partially present / config-dependent:
- Auth: code and migrations exist; runtime enablement depends on auth env/config (`authEnabled`).
- Ask quota: free accounts 3/day per login page copy; quota state in DB migration `0004`.

## 5. Data model and persistence findings

- Lot stored as JSON payload (`src/lib/lot-schema.ts`, `lot-payload.ts`, `lot-backup.ts`) with zod-style import schema; local persistence via Zustand persist; server persistence via lots functions + PGlite/Postgres fallback.
- Migrations: auth user tables (0001), lots (0002), lot shares (0003), budget ask usage (0004).
- Plant catalog is data-driven from `data/plants.v1.json`; no per-plant DB rows.

## 6. Known issues (pre-existing, recorded not fixed)

- `npm run lint` errors:
  - `src/lib/app-data/client.server.ts:281` — empty block (`no-empty`).
  - `src/lib/auth/claim-unverified-local.test.ts:94` — `prefer-const`.
- 7 lint warnings (unused vars in `src/lib/yard-preview-3d.ts:73`, `src/lib/yard-preview-plants.ts:517`, etc.).
- Build emits rolldown `use client` directive warnings from `@tanstack/react-router` ESM files.
- Untracked plan/screenshot files (see §2) — not committed.
- Undo/redo has no dedicated unit test (a store test would need alias resolution for zustand/@ imports).

## 7. Recommended implementation order (Phase Zero output; Phase One next)

1. Git checkpoint: decide handling of untracked plan + screenshots (plan itself is untracked; do not commit unless asked).
2. Record baseline (done: typecheck clean, 98 tests pass, build pass, lint has 2 pre-existing errors).
3. Produce this audit (done).
4. Phase One per plan §4: accounts/ownership, project persistence (create/reopen/rename/duplicate/delete, autosave status, undo/redo, project dashboard), server-side validation.

## 8. Files/areas that should not be changed without special care

- `public/__grok/`, `server/middleware/grok-pwa.ts`, `scripts/grok-pwa-*` (platform chrome).
- `public/textures/trees/**` billboard PNGs and the billboard manifest/spec tests.
- Generated files: `src/lib/plants.generated.ts`, `src/lib/yard-preview-billboard-manifest.generated.ts` (regenerated via `npm run plants:import` / sync script).
- Shell contract files (`AGENTS.md`, `startup.sh`, `vite.config.ts`, `tsconfig.json`).
- `.env.local` (never read or commit).
