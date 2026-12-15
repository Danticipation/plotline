# PLOTLINE Pilot — Phase Two Task 3 (revised)

Rev. 2 responds to PR #34 review feedback: independent sources only, no
derivation from `kind`, real researched facts, toxicity caution, and a
completeness-vs-confidence split. Full-catalog research (Task 4) stays on hold.

## Pilot selection (18 plants, all kinds)

- tree: vine-maple, serviceberry
- evergreen: western-red-cedar, arborvitae, italian-cypress
- shrub: oregon-grape, rhododendron, hydrangea
- perennial: lavender, coneflower, hosta
- grass: feather-reed, deer-grass
- ground: sword-fern, creeping-thyme
- edible: blueberry, apple, meyer-lemon

## Researched subset (4 plants, NC State Extension, accessed 2026-12-14)

Source for all four: North Carolina Extension Gardener Plant Toolbox
(NC State University), `verified` status.

### lavender (Lavandula angustifolia)
URL: https://plants.ces.ncsu.edu/plants/lavandula-angustifolia/
Populated: growthRate moderate, growthCharacteristics, soilPreferences
(loam/sand/rocky), soilDrainage well-drained, droughtTolerance high,
leafHabit evergreen, bloomSeason [summer], flower/foliage/fruit notes,
pollinatorValue moderate, toxicity (humans/dogs/cats toxic; low-severity
note), spacingFt 3, pruning, maintenance, regional mediterranean/native.
Completeness: 15/15 tracked fields. Confidence: 15/15 verified.

### coneflower (Echinacea purpurea)
URL: https://plants.ces.ncsu.edu/plants/echinacea-purpurea/
Populated: growthRate fast, soilPreferences (clay/loam/sand/rocky),
soilDrainage well-drained, droughtTolerance moderate, leafHabit deciduous,
bloomSeason [summer], flower/fruit notes, pollinatorValue high,
wildlifeValue high, spacingFt 3, pruning, maintenance, regional
eastern-central-us/native.
Unresolved: toxicity — source page fetched had no poison section in the
retrieved text, so toxicity stays absent (unknown), never "non-toxic".
Bloom discrepancy (per review): the page's overview says flowers mature
"early summer through mid-fall", its detailed flower description says
"June to August", and its structured Flower Bloom Time field says
"Summer". `bloomSeason: ["summer"]` follows the structured field; the
conflicting overview wording is recorded here, not discarded.
`growthRate: fast` stands: the structured field explicitly lists "Rapid".
Completeness: 13/15. Confidence: 13/13 populated verified; 2 unknown.

### western-redcedar (Thuja plicata)
URL: https://plants.ces.ncsu.edu/plants/thuja-plicata/
Populated: leafHabit evergreen, foliageCharacteristics, soilDrainage
well-drained, droughtTolerance low ("does not tolerate drought"),
wildlifeValue moderate, maintenance, regional pacific-northwest/native.
Unresolved: growthRate — source conflicts with itself (structured field
"Medium" vs description "fast, 2 to 3 feet per year"); omitted and flagged.
Soil texture ("High Organic Matter") has no schema enum match; omitted.
Spacing classes (12-24 ft / 24-60 ft) not a single recommended spacing; omitted.
Completeness: 7/15. Confidence: 7/7 populated verified; 1 conflicting, rest unknown.

### hydrangea (Hydrangea macrophylla)
URL: https://plants.ces.ncsu.edu/plants/hydrangea-macrophylla/
Populated: growthRate fast, leafHabit deciduous, soilPreferences
(clay/loam/sand), soilDrainage well-drained, bloomSeason [spring, summer],
flowerCharacteristics (pH color shift), pollinatorValue moderate,
toxicity (humans/dogs/cats toxic; low-severity note), spacingFt 6,
pruning (before Aug 1; old wood), maintenance, regional east-asia/native.
Unresolved: droughtTolerance not stated by source; stays unknown.
Completeness: 12/15. Confidence: 12/12 populated verified; 3 unknown.

## Mapping rules used

- NC State "Rapid" → fast, "Medium" → moderate, "Slow" → slow.
- Unqualified "drought tolerant" → high; "drought tolerant once
  established" → moderate; "does not tolerate drought" → low.
- "Attracts pollinators/butterflies" listed → pollinatorValue moderate;
  rich wildlife-value text (larval hosts, seed food) → high.
- Planting Space Diameter range → `spacingFt` stores the upper bound.
- Toxicity: source "problem for cats/dogs" tags / low-severity poison
  section → `toxic` with a context note. Absence is never `non-toxic`.

## Toxicity rule (per review #6)

`non-toxic` in this schema means only "this named source lists no toxicity
for that group." It is never a blanket guarantee of safety. UI must always
show toxicity with its source, date, and scope note; missing toxicity
displays as unknown. See `PLOTLINE_PLANT_DATA.md`.

## Removed earlier pilot values

- `leafHabit` + `sources` derived from the catalog `kind` field were
  removed from arborvitae and italian-cypress (not independent sources).
- western-redcedar's kind-derived entry was replaced by the NC State entry.

## Review step

No subagent tool is available in this session, so a second agent could not
review. A verification pass re-read each fetched page against the stored
entries field by field; the one self-conflict found (western-redcedar
growth rate) was omitted and recorded above instead of guessed.

## Completeness vs confidence (architectural note)

Pilot subset: 47 populated facts, 47 verified, 0 unverified, 1 conflicting
(omitted). The other 14 pilot plants: 0 populated. Full-catalog reporting
(Task 4) must keep these as separate counts per plant and per field.

## Tests

- `npm run plants:import` — 136 plants, validates new fields.
- `npm test` — includes 5 new plant-import-schema tests.
- Typecheck and lint: see PR.

## Stop point

Task 4 (full catalog) waits for reviewer approval of this revised pilot.
