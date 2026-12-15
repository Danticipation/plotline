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
- **Blockers:** No dedicated store history test
- **Next action:** Add a store history test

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
