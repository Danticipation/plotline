# PLOTLINE Pilot — Phase Two Task 3

Pilot selection (18 plants, all kinds):

- tree: vine-maple, serviceberry
- evergreen: western-red-cedar, arborvitae, italian-cypress
- shrub: oregon-grape, rhododendron, hydrangea
- perennial: lavender, coneflower, hosta
- grass: feather-reed, deer-grass
- ground: sword-fern, creeping-thyme
- edible: blueberry, apple, meyer-lemon

## Populated this turn

Only facts derivable from existing catalog data, marked `unverified`:

- `leafHabit: "evergreen"` on the 3 evergreen-kind pilot plants (western-red-cedar, arborvitae, italian-cypress), sourced to the existing catalog `kind` field (`"evergreen"`), per `PLOTLINE_PLANT_DATA.md`.

No other new facts were populated. External-source research requires source access and human review; model memory is not a source (see `PLOTLINE_PLANT_DATA.md`).

## Schema / research problems found

- None blocking. The pipeline (JSON → import schema → `plants.generated.ts` → `Plant` type) carries the new optional fields; existing records validate unchanged.
- `spacingFt` is intentionally separate from `spreadFt`; nothing derives one from the other.
- Toxicity absence = unknown; UI must not show "safe" (Task 5).

## Validation

- `npm run plants:import` regenerates cleanly; 136 plants.
- Schema tests cover: minimal row, new-field row, unknown key rejected, bad enum rejected, missing `nativeStatus` stays unknown.
- Full suite, typecheck, lint: see PR description.

## Stop point

Full-catalog population (Task 4) waits for pilot approval with external sourced facts.
