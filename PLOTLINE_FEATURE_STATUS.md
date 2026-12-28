# PLOTLINE_FEATURE_STATUS

Status of the major workstreams from `PLOTLINE_MASTER_DEVELOPMENT_EXECUTION_PLAN.md`.

## Workstream: Phase Zero baseline

- **Owner:** Core App Agent
- **Status:** Verified
- **Branch:** `phase-one-undo-redo`
- **Scope:** Baseline audit, architecture review, build/test/type-check baseline
- **Files changed:**
  - `PLOTLINE_BASELINE_AUDIT.md`
  - `PLOTLINE_MASTER_DEVELOPMENT_EXECUTION_PLAN.md`
- **Tests run:**
  - `npm run typecheck`, `npm test`, `npm run build`, `npm run lint`
- **Results:** typecheck pass, 98 tests pass, build pass, lint matches baseline (2 pre-existing errors)
- **Blockers:** None
- **Next action:** None

## Workstream: Accounts and ownership (Phase One)

- **Owner:** Core App Agent
- **Status:** Implemented
- **Branch:** `phase-one-undo-redo`
- **Scope:** Sign-in, session handling, per-user project isolation, protected project operations
- **Files changed:**
  - `src/lib/auth/*`, `src/routes/login.tsx`, `src/routes/api/auth/$.ts`
- **Tests run:**
  - `npm test`
- **Results:** pass (101 tests)
- **Blockers:** None
- **Next action:** None

## Workstream: Project persistence (Phase One)

- **Owner:** Core App Agent
- **Status:** In Progress
- **Branch:** `phase-one-undo-redo`
- **Scope:** Create, save, reopen, rename, duplicate, delete, autosave status, last modified date, server-side validation
- **Files changed:**
  - `src/lib/lot-copy.ts`
  - `src/lib/lot-copy.test.ts`
  - `src/lib/lots.functions.ts`
  - `src/hooks/use-lot-sync.ts`
  - `src/components/lot-dialog.tsx`
- **Tests run:**
  - `npm test`
- **Results:** typecheck pass, 101 tests pass (3 new for lot-copy), build pass
- **Blockers:** Free tier limit is one lot, so duplicate has no room in the UI
- **Next action:** Expose duplicate when the free limit allows more than one lot

## Workstream: Undo and redo (Phase One)

- **Owner:** Core App Agent
- **Status:** Implemented (on branch `phase-one-undo-redo`)
- **Scope:** Add, move, update, remove plant and spot, set lot meta, add placements, clear plants; undo/redo via past/future stacks
- **Files changed:**
  - `src/lib/store.ts`
  - `src/components/studio.tsx`
- **Tests run:**
  - `npm test`
- **Results:** typecheck pass, 101 tests pass
- **Blockers:** None
- **Next action:** None

## Workstream: Project dashboard (Phase One)

- **Owner:** Core App Agent
- **Status:** In Progress
- **Branch:** `phase-one-undo-redo`
- **Scope:** Project list with save status and last modified date, create/open/switch/delete with confirmation
- **Files changed:**
  - `src/components/lot-dialog.tsx`
- **Tests run:**
  - `npm test`
- **Results:** typecheck pass, 101 tests pass
- **Blockers:** None
- **Next action:** None (rename via lot dialog after row click)

## Workstream: Plant catalog schema audit (Phase Two)

- **Owner:** Core App Agent
- **Status:** Audited
- **Branch:** `phase-one-undo-redo`
- **Scope:** Existing plant schema vs Phase Two §5.1 desired fields; catalog counts vs docs
- **Findings:**
  - `data/plants.v1.json`: 136 records; fields `id,name,latin,kind,zoneMin,zoneMax,sun,water,heightFt,spreadFt,note,avoid,caution,tags`. All fields except `tags` are populated on all 136 records; `tags` present on 46.
  - Kind counts match the plan table exactly: tree 27, evergreen 22, shrub 27, perennial 23, grass 10, ground 9, edible 18.
  - README claim of 136 plants is correct; no reconciliation needed.
  - Already present vs §5.1: common name, botanical name, category, USDA zones, mature height/spread, sun, water.
  - Missing vs §5.1: growth rate, soil preferences, soil drainage, drought tolerance, evergreen/deciduous flag, bloom season, flower/foliage/fruit traits, native status, invasive status, wildlife/pollinator value, toxicity warnings, pruning/maintenance, spacing, climate notes, data source/verification status.
- **Tests run:** `npm test`
- **Results:** 104 tests pass; schema audit read-only, no code changes
- **Blockers:** None
- **Next action:** Task 4 — populate remaining plants in batches of 15-20 from named sources (Task 3 pilot approved; schema + standards + pilot in PR #34)

## Workstream: Phase Three mature-size audit (2D/3D)

- **Owner:** Core App Agent
- **Status:** Audited
- **Scope:** Plan section 6.3: consistent mature height/spread across 2D, placement, advice, 3D
- **Findings:**
  - 2D plan circle radius is `spreadFt / 2` (`plan-draw.ts:410`, fallback at 644). Footprint reflects expected spread.
  - Placement/collision uses `max(spreadFt, 2)` (`place.ts:13`). Same underlying dimension.
  - Advice canopy checks use `spreadFt / 2` for the plant and its neighbor (`advice.ts:348-356`). Overlap warnings share the same dimensions.
  - 3D preview uses `heightFt` for height and `spreadFt / 2` for radius (`yard-preview-plants.ts:739-740`). Scale is consistent with 2D.
  - Building clearance is a heuristic (6-16 ft from `spreadFt * 0.45`, capped), labeled as an estimate, not a measured clearance.
- **Gaps:** no separate estimate flag exists for unknown dimensions; `spreadFt`/`heightFt` are required catalog values, so "unknown" only appears via fallbacks when a plant record is missing.
- **Tests run:** none this turn (read-only audit)
- **Blockers:** None
- **Next action:** Decide whether to add an estimate/unknown marker for dimensions

## Workstream: Phase Three placement-tools audit (6.2)

- **Owner:** Core App Agent
- **Status:** Audited
- **Scope:** Plan section 6.2 checklist against current code
- **Findings:**
  - Select, move, delete: yes (canvas hit testing, drag, remove actions).
  - Zoom and pan: yes (2D view and 3D OrbitControls).
  - Pinch: yes (touch handling present).
  - Boundary awareness: yes (placements clamped to the lot).
  - Selection feedback: yes (selected drawing plus inspector panel).
  - Contextual plant info: yes (inspector).
  - Duplicate: no.
  - Rotate as a design action: no; "rotate" hits are 3D camera controls only.
  - Grid or measurement aids: no; "grid" hits are CSS layout classes.
  - Alignment and spacing aids: no.
- **Tests run:** none this turn (read-only audit)
- **Blockers:** None
- **Next action:** Implement duplicate for plants and spots as the smallest useful missing tool
- **Implemented:** Duplicate for plants and spots (`duplicatePlant`, `duplicateSpot`) with undo history; buttons in the inspector.
- **Verified:** typecheck pass, 111 tests pass, production build pass, lint at baseline.

## Workstream: Phase Three design-workflow review (6.1)

- **Owner:** Core App Agent
- **Status:** Reviewed
- **Scope:** Plan section 6.1 eight workflow steps against current UI
- **Findings:**
  - Create/open project: lot dialog plus cloud-lot import/replace offers in studio.
  - Define area and site: lot dialog (size, soil, city, north, budget).
  - Structures and boundaries: tool row (select plus spot kinds incl. house, shop, shed).
  - Search plants: plant rail search box.
  - Place and arrange: tap or drag from rail; move and delete on canvas; duplicate added.
  - Review size and fit: rail size text, inspector details, yes/marginal/no verdict.
  - Switch 2D and 3D: View button opens the lens/3D view.
  - Save and share: autosave for signed-in lots; backup, export and share in lot dialog.
- **Gaps:** site setup and share live inside one lot dialog, so they are easy to miss; no guided first-run tour.
- **Tests run:** none this turn (read-only review)
- **Blockers:** None
- **Next action:** Improve discoverability of share/export (or continue with 6.4 3D review)

## Workstream: Phase Three 3D preview review (6.4)

- **Owner:** Core App Agent
- **Status:** Reviewed
- **Scope:** Plan section 6.4 checklist against the current Three.js preview
- **Findings:**
  - Plant silhouettes: billboard PNGs with archetype and general fallbacks, plus procedural fallback.
  - Visual variation: per-plant billboards plus archetype grouping; limited where no art exists.
  - Relative scale: height and spread come from catalog mature dimensions (see 6.3 audit).
  - Ground, structures, boundary: ground plane, structure kit, lot outline present.
  - Lighting and camera: hemisphere, ambient, fill and shadow-casting sun; OrbitControls with configured limits.
  - Selection feedback: selected plant id drives the rebuild; no hover state exists.
  - Performance: plants drawn with InstancedMesh; shadow map is 2048, which may be heavy on mid-range phones.
  - Cleanup: geometry, materials, textures, renderer, controls and the pointerdown listener are all disposed or removed (listener add at yard-preview-3d.tsx:174, remove at :180).
- **Gaps:** no hover feedback; shadow-map cost unmeasured on mobile.
- **Tests run:** none this turn (read-only review)
- **Blockers:** None
- **Next action:** Continue with 6.5 growth-over-time visualization, or add hover feedback

## Workstream: Phase Three mobile interaction (6.6 partial)

- **Status:** Implemented
- **Scope:** Bigger default lot zoom on phones; long-press assets for actions
- **Changes:**
  - Plan canvas seeds zoom 1.8 on screens under 640 px wide (Fit still resets to 1).
  - 2D long-press (500 ms) on a plant or spot selects it and opens the notes sheet (resize fields for spots, delete actions, drag to move).
  - 3D (lens) long-press on a plant selects it and opens the same sheet; the sheet now sits above the 3D view.
- **Limitations:** 3D picking covers plants only, not structures; no pinch zoom in the 2D canvas.
- **Verified:** typecheck pass, 111 tests pass, production build pass, lint at baseline. No browser check was possible in the worktree.

## Workstream: Spot layer bring-to-front

- **Status:** Implemented
- **Scope:** Select a spot and reorder it last so 2D draws it on top.
- **Changes:**
  - `bringSpotToFront` in `src/lib/store.ts` with undo history; no-op when already last.
  - "Bring to top" button in the spot inspector beside Make a copy and Remove spot.
- **Notes:** 3D spot height is set by kind (hardscape sits above lawn), not array order.
- **Verified:** typecheck pass, 112 tests pass, production build pass, lint at baseline.

## Workstream: Phase Three growth-over-time visualization (6.5)

- **Status:** Implemented
- **Scope:** Plan section 6.5 — preview the planting at Year 0, 2, 5 and 10 using growth-rate and mature-size data, labeled as an illustrative estimate.
- **Changes:**
  - `src/lib/growth.ts`: `growthFraction` (exponential approach to mature size; time constant fast 2.5, moderate 4.5, slow 8 years; all plants start at 10% of mature size) and `plantGrowthScale`. Missing growth rate falls back to moderate.
  - `src/lib/growth.test.ts`: monotonic, bounded, rate ordering, missing data and view-scale tests.
  - 3D preview accepts a `GrowthView` (`mature` or 0/2/5/10); the year is part of the plant rebuild key and each plant group scales uniformly from its catalog height/spread.
  - Lens view gets a "Plant size over time" selector (Mature, Year 0, Year 2, Year 5, Year 10) with an on-screen "illustrative estimate" note whenever a year is chosen.
- **Limitations:** Not species-specific growth curves; year view applies to the 3D lens preview only (2D plan footprints stay at mature spread); camera framing still uses mature footprints.
- **Verified:** typecheck pass, 119 tests pass, production build pass, lint clean on touched files.
