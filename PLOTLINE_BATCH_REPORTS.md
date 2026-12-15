# PLOTLINE Batch Reports — Task Four

## Batch 1 (20 plants, catalog order)

Plants: vine-maple, japanese-maple, serviceberry, redbud, red-oak,
river-birch, crape-myrtle, desert-willow, palo-verde, olive, live-oak,
arborvitae, italian-cypress, blue-spruce, southern-magnolia,
oregon-grape, rhododendron, texas-sage, lilac, boxwood.

Source for all populated plants: North Carolina Extension Gardener Plant
Toolbox (NC State University), accessed 2026-12-14, status `verified`.
URLs are recorded per plant in `sources[]` in `data/plants.v1.json`.

- Facts populated (Batch 1): 210 across 19 plants (palo-verde: 0, no
  NC State page found; left fully unknown, needs another approved source).
- Verified facts: 209 (one populated field, river-birch `pollinatorValue`,
  is not listed in its source facts array; counted as unverified here).
- Conflicting facts: 2 recorded, neither silently resolved —
  vine-maple drought (description says moisture-dependent; landscape
  resistance lists Dry Soil) → `droughtTolerance` left absent;
  oregon-grape toxicity (poison section vs edible-fruit note) → stored as
  toxic with context note.
- Unknown facts stay absent per standard (no guessing).

Schema limitations found: "High Organic Matter" soil texture and
multi-class planting-space ranges have no exact schema value; those
fields were left absent rather than approximated (japanese-maple,
oregon-grape soil; red-oak/live-oak spacing ">60 feet").

Review: no second agent available; field-by-field self-check against
fetched pages performed (same limitation as pilot).

## Cumulative catalog statistics (after Batch 1)

- Plants total: 136. With sources: 23 (4 pilot + 19 Batch 1).
- growthRate 22, growthCharacteristics 1, soilPreferences 20,
  soilDrainage 23, droughtTolerance 15, leafHabit 22, bloomSeason 19,
  flowerCharacteristics 19, foliageCharacteristics 4,
  fruitCharacteristics 7, pollinatorValue 17, wildlifeValue 17,
  toxicity 7, spacingFt 15, pruning 7, maintenance 22,
  seasonalMaintenance 0, regional 22.
- Completeness and confidence stay separate: populated counts above;
  verified counts are per-plant in `sources[].facts` (Batch 1: 209).
