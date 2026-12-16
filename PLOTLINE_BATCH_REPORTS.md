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

## Batch 2 (20 plants, catalog order)

Plants: red-yucca, hosta, russian-sage, daylily, agave, feather-reed,
deer-grass, forest-grass, sword-fern, creeping-thyme, liriope, blueberry,
apple, fig, meyer-lemon, rosemary, ponderosa-pine, shore-pine,
western-white-pine, red-maple.

Source: NC State Extension Plant Toolbox, accessed 2026-12-14, `verified`
(per-plant URLs in `sources[]`).

- Facts populated (Batch 2): 182 across 18 plants; verified 182.
- Empty (no NC State page found): deer-grass, meyer-lemon — left unknown.
- Conflicts recorded, not guessed:
  - blueberry growthRate: structured field "Medium" vs description
    "slow-growing" → field omitted.
  - feather-reed bloomSeason: structured field lists all four seasons →
    omitted; flower note kept.
  - sword-fern leafHabit: structured "Broadleaf Evergreen" vs description
    "evergreen or semi-evergreen" → stored evergreen per structured field.
  - river-birch (Batch 1 fix): unsupported `pollinatorValue` removed;
    its source page lists no pollinators under Attracts.
- Spacing semantics: see `PLOTLINE_PLANT_DATA.md` (planting-space diameter
  classes stored as upper-bound size hints, not center-to-center spacing).

## Cumulative after Batch 2

- Plants with sources: 41 of 136 (4 pilot + 19 Batch 1 + 18 Batch 2).
- growthRate 37, growthCharacteristics 1, soilPreferences 35,
  soilDrainage 41, droughtTolerance 25, leafHabit 37, bloomSeason 35,
  flowerCharacteristics 33, foliageCharacteristics 4,
  fruitCharacteristics 11, pollinatorValue 26, wildlifeValue 30,
  toxicity 11, spacingFt 26, pruning 9, maintenance 39,
  seasonalMaintenance 0, regional 40.
- Review: no second agent available; field-by-field self-check against
  fetched pages performed.

## Batch 3 (16 plants)

Plants: sugar-maple, tulip-poplar, sweetgum, thornless-honeylocust,
lacebark-elm, chinese-pistache, flowering-dogwood, kousa-dogwood,
prairifire-crabapple, saucer-magnolia, honey-mesquite, chaste-tree,
douglas-fir, leyland-cypress, spartan-juniper, pfitzer-juniper.

Source: NC State Extension Plant Toolbox, accessed 2026-12-14, `verified`
(per-plant URLs in `sources[]`).

- Facts populated (Batch 3): 110 across 11 plants; verified 110.
- Empty (no NC State page): prairifire-crabapple (cultivar),
  honey-mesquite, leyland-cypress, spartan-juniper, pfitzer-juniper
  (cultivars; species page not substituted for cultivar facts).
- Conflicts/gaps recorded, not guessed:
  - lacebark-elm bloomSeason field lists Fall/Spring/Summer → omitted.
  - lacebark-elm leafHabit correction (review): the page's structured field lists
    "Deciduous Semi-evergreen" while its description says "woody, deciduous".
    The earlier "semi-evergreen" value was removed (and from source facts);
    field left absent as unknown rather than picking one. Common name
    "Evergreen Elm" was not used as evidence.
  - feather-reed (Batch 2) similar all-season listing omitted in Batch 2.
  - thornless-honeylocust sourced from species page; catalog plant is the
    thornless variety — noted here, no variety-level facts claimed.
  - saucer-magnolia regional entry carries hybrid-parentage warning only.
- Review: no second agent available; field-by-field self-check performed.

## Cumulative after Batch 3

- Plants with sources: 52 of 136.
- growthRate 48, growthCharacteristics 1, soilPreferences 45,
  soilDrainage 52, droughtTolerance 30, leafHabit 47, bloomSeason 45,
  flowerCharacteristics 42, foliageCharacteristics 4,
  fruitCharacteristics 12, pollinatorValue 33, wildlifeValue 40,
  toxicity 11, spacingFt 29, pruning 10, maintenance 49,
  seasonalMaintenance 0, regional 51.

## Spacing review (Batch 2 corrections)

Cursor Bugbot flagged `spacingFt: 60` on vine-maple, arborvitae, apple.
Each cited NC State page was reopened and checked:

- vine-maple (acer-circinatum): "Planting Space Diameter: 24-60 feet"
- arborvitae (thuja-occidentalis): "Planting Space Diameter: 24-60 feet"
- apple (malus-domestica): "Planting Space Diameter: 24-60 feet"

All three directly state the 24-60 ft class, so the stored upper bound
(60) is supported under the `PLOTLINE_PLANT_DATA.md` spacing rule.
Values retained unchanged; verified-fact counts unchanged. The class is
NC Extension's coarse size bucket, independent of recorded mature spread
(vine-maple width 15-20 ft, arborvitae 10-15 ft, apple to 30 ft), and is
stored as a diameter-class hint, never as center-to-center spacing.

## Batch 4 (20 plants)

Plants: palo-verde, deer-grass, meyer-lemon, prairifire-crabapple,
honey-mesquite, leyland-cypress, spartan-juniper, pfitzer-juniper,
hicks-yew, rocky-mountain-juniper, dwarf-alberta-spruce, mugo-pine,
azalea, nellie-stevens-holly, spirea, knockout-rose, arrowwood-viburnum,
panicle-hydrangea, forsythia, weigela.

Sources: NC State Extension Plant Toolbox (plant pages plus genus pages
for malus, rosa, rhododendron), Missouri Botanical Garden Plant Finder
(deer-grass, meyer-lemon), accessed 2026-12-14, all `verified`.

- Facts populated (Batch 4): 160 across 19 plants; verified 160.
- Empty, no suitable source found: honey-mesquite. USDA PLANTS profile is
  client-rendered (no readable text), UF/IFAS search returned nothing
  usable, and no OSU or NC State page exists for it. Left unknown.
- Correction round (final review): palo-verde filled from OSU
  (Cercidium floridum page), leyland-cypress and dwarf-alberta-spruce
  from OSU, nellie-stevens-holly from NC State. All five plants have a
  documented outcome.
- OSU sourcing note: Oregon State University Landscape Plants is a
  university plant database (not an extension service). Facts recorded
  only where the page states them.
- Documented source-level limitations (not silent substitution):
  - prairifire-crabapple: Malus genus page only; cultivar traits unknown.
  - knockout-rose: Rosa genus page only; cultivar traits unknown.
  - azalea: Rhododendron genus page; page covers azaleas and rhododendrons.
  - spartan-juniper, pfitzer-juniper: Juniperus chinensis species page.
  - hicks-yew: Taxus x media hybrid page; 'Hicksii' is a cultivar of it.
- Ambiguous facts left absent: meyer-lemon bloomSeason (source says
  "seasonal bloomer"), mugo-pine spacingFt (two classes listed), azalea
  leafHabit (genus lists both evergreen and deciduous).
- Spirea: page calls it weedy/naturalizing; regional note recorded,
  invasiveStatus left unknown.
- palo-verde leafHabit: OSU says "drought-deciduous"; mapped to
  `deciduous` (drops leaves), nuance recorded here.

## Cumulative after Batch 4

- Plants with sources: 71 of 136.
- growthRate 64, growthCharacteristics 1, soilPreferences 58,
  soilDrainage 69, droughtTolerance 38, leafHabit 64, bloomSeason 56,
  flowerCharacteristics 54, foliageCharacteristics 8,
  fruitCharacteristics 14, pollinatorValue 41, wildlifeValue 50,
  toxicity 14, spacingFt 37, pruning 10, maintenance 65,
  seasonalMaintenance 0, regional 66.

## Batch 5 (20 plants)

Plants: honey-mesquite, loropetalum, indian-hawthorn, gardenia, camellia,
rose-of-sharon, abelia, smoke-bush, ocotillo, red-flowering-currant,
apache-plume, black-eyed-susan, autumn-joy-sedum, catmint, peony,
bearded-iris, meadow-sage, autumn-sage, coral-bells, shasta-daisy.

Sources: NC State Extension Plant Toolbox (17 pages), Oregon State
University Landscape Plants (ocotillo), accessed 2026-12-14, `verified`.

- Facts populated (Batch 5): 189 across 18 plants; verified 189.
- Empty: honey-mesquite (no usable source; see Batch 4 note), peony
  (no NC State page for Paeonia lactiflora).
- Documented source-level limitations:
  - autumn-joy-sedum: Hylotelephium spectabile species page; 'Autumn Joy'
    is a cultivar/hybrid, so cultivar traits are unknown.
- Ambiguous facts left absent: loropetalum, abelia (leaf habit lists
  several states), apache-plume, shasta-daisy (deciduous vs
  semi-evergreen), smoke-bush maintenance ("Low Medium").

## Cumulative after Batch 5

- Plants with sources: 89 of 136.
- growthRate 78, growthCharacteristics 1, soilPreferences 72,
  soilDrainage 87, droughtTolerance 52, leafHabit 76, bloomSeason 73,
  flowerCharacteristics 72, foliageCharacteristics 9,
  fruitCharacteristics 15, pollinatorValue 57, wildlifeValue 64,
  toxicity 18, spacingFt 50, pruning 10, maintenance 80,
  seasonalMaintenance 0, regional 84.

## Batch 6 (18 plants)

Plants: moonbeam-coreopsis, astilbe, garden-phlox, golden-barrel, saguaro,
fountain-grass, maiden-grass, pink-muhly, blue-oat-grass, switchgrass,
mondo-grass, pachysandra, ajuga, angelina-sedum, raspberry, grape,
muscadine, pomegranate.

Sources: NC State Extension Plant Toolbox (14 pages), Oregon State
University Landscape Plants (saguaro), accessed 2026-12-14, `verified`.

- Facts populated (Batch 6): 144 across 15 plants; verified 144.
- Empty: moonbeam-coreopsis, angelina-sedum, grape (no NC State or OSU
  page found for the species/cultivar slugs tried).
- Documented source-level limitations:
  - golden-barrel: Echinocactus genus page; cultivar-level traits unknown.
- Regional/status notes recorded, not guessed:
  - maiden-grass: NC Extension calls the species invasive in North
    Carolina and highly flammable. The North Carolina regional entry
    records that as a warning only; invasiveStatus is omitted because
    the catalog plant is the 'Morning Light' cultivar and no
    cultivar-specific evidence was found.
  - red-flowering-currant (follow-up): North Carolina regional warning
    added; Ribes are prohibited in NC as white pine blister rust hosts.
- Ambiguous facts left absent: ajuga and raspberry leaf habit, raspberry
  spacing (two classes), switchgrass drainage mapped to `any` (all
  drainage states listed).

## Cumulative after Batch 6

- Plants with sources: 104 of 136.
- growthRate 92, growthCharacteristics 1, soilPreferences 85,
  soilDrainage 102, droughtTolerance 60, leafHabit 85, bloomSeason 87,
  flowerCharacteristics 87, foliageCharacteristics 9,
  fruitCharacteristics 16, pollinatorValue 65, wildlifeValue 72,
  toxicity 18, spacingFt 62, pruning 10, maintenance 92,
  seasonalMaintenance 0, regional 99.

## Batch 7 (18 plants)

Plants (catalog indexes 109-126): strawberry, sour-cherry, plant-3
(white oak), plant-4 (eastern white pine), plant-5 (paper birch),
plant-12 (ginkgo), plant-13 (american holly), plant-14 (bald cypress),
plant-17 (Hydrangea macrophylla), plant-21 (witch hazel), plant-25
(Agave americana), plant-26 (yucca), plant-33 (Sedum spectabile),
plant-35 (Coreopsis verticillata), plant-38 (bleeding heart), plant-40
(Vinca minor), plant-43 (goldmoss sedum), plant-45 (blue fescue).

Sources: NC State Extension Plant Toolbox, accessed 2026-12-14,
`verified` (per-plant URLs in `sources[]`).

- Facts populated (Batch 7): 173 across 17 plants; verified 173.
- Empty: plant-35 coreopsis. No NC State page was found for
  Coreopsis verticillata after trying several slugs, so no facts were
  added despite the review expecting one.
- Documented name/source limitations:
  - plant-33: page is Hylotelephium spectabile; Sedum spectabile is the
    former name (synonym).
  - plant-38: page is Lamprocapnos spectabilis; Dicentra spectabilis is
    the former name (synonym).
- Classification notes:
  - bald cypress: source says deciduous. Existing `kind: evergreen` kept
    as instructed; flagged for a separate classification decision.
    `leafHabit` records deciduous.
  - Vinca minor: North Carolina regional entry marked invasive
    (NC Invasive Plant Council), scoped to NC only.
  - goldmoss sedum: weedy/aggressive caution kept as a regional warning
    on its native entry; no invasive classification invented.
- Ambiguous facts left absent: ajuga-style mixed leaf states (goldmoss
  sedum lists evergreen and deciduous), spacing where several classes
  are listed (bleeding heart, ginkgo, bald cypress, eastern white pine).
- Spacing: values follow the documented planting-space-diameter rule,
  never mature spread or center-to-center spacing.

## Cumulative after Batch 7

- Plants with sources: 121 of 136.
- growthRate 107, growthCharacteristics 1, soilPreferences 100,
  soilDrainage 119, droughtTolerance 63, leafHabit 99, bloomSeason 103,
  flowerCharacteristics 103, foliageCharacteristics 9,
  fruitCharacteristics 17, pollinatorValue 77, wildlifeValue 83,
  toxicity 27, spacingFt 71, pruning 11, maintenance 109,
  seasonalMaintenance 0, regional 116.

## Batch 8 (15 plants)

Plants: honey-mesquite, peony, moonbeam-coreopsis, angelina-sedum,
grape, plant-35 (Coreopsis verticillata), plant-48 (little bluestem),
plant-50 (pear), plant-54 (thyme), plant-55 (mint), plant-56 (lemon),
plant-57 (lime), plant-58 (orange), plant-59 (Agave azul), plant-60
(common sage).

Sources: NC State Extension Plant Toolbox, accessed 2026-12-15,
`verified` (per-plant URLs in `sources[]`).

- Facts populated (Batch 8): 65 across 7 plants; verified 65.
- Empty after this batch: honey-mesquite, peony, moonbeam-coreopsis,
  angelina-sedum, grape, plant-35 coreopsis, plant-57 lime, plant-59
  Agave azul. No usable page was found for these slugs; their facts stay
  unknown rather than borrowed from related plants.
- Notes:
  - Agave azul: the name does not resolve to a verified species page;
    identity is uncertain, so no facts were added.
  - Lemon and orange bloom seasons were omitted because the source
    lists all four seasons.
- Spacing: values follow the documented planting-space-diameter rule.

## Cumulative after Batch 8

- Plants with sources: 128 of 136.
- growthRate 113, growthCharacteristics 1, soilPreferences 107,
  soilDrainage 126, droughtTolerance 66, leafHabit 106, bloomSeason 109,
  flowerCharacteristics 110, foliageCharacteristics 9,
  fruitCharacteristics 18, pollinatorValue 84, wildlifeValue 85,
  toxicity 30, spacingFt 76, pruning 11, maintenance 116,
  seasonalMaintenance 0, regional 123.
