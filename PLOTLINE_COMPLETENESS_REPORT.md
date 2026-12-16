# PLOTLINE_COMPLETENESS_REPORT

Date: 2026-12-16
Catalog: 136 plants (Phase Two, no new plants added).
Data snapshot: branch `batch-seven-plants` (after Batches 1-8).

Completeness (is a field filled?) and confidence (was it verified by a
named source?) are reported separately. A populated field is not
automatically a verified one.

## Summary

| Measure | Count |
|---|---:|
| Plants | 136 |
| Plants with at least one source | 128 (94.1%) |
| Plants without a source | 8 |
| Sources with non-verified status | 0 |
| Populated facts listed in their source `facts[]` | all |

Plants still without sources (no usable page found, or identity unclear):
honey-mesquite, peony, moonbeam-coreopsis, angelina-sedum, grape,
plant-35 (Coreopsis verticillata), plant-57 (lime), plant-59 (Agave azul).
These are left unknown, never filled from related plants.

## Per-field completeness

| Field | Populated | % of plants | Verified | Unknown |
|---|---:|---:|---:|---:|
| growthRate | 113 | 83.1% | 113 | 23 |
| growthCharacteristics | 1 | 0.7% | 1 | 135 |
| soilPreferences | 107 | 78.7% | 107 | 29 |
| soilDrainage | 126 | 92.6% | 126 | 10 |
| droughtTolerance | 66 | 48.5% | 66 | 70 |
| leafHabit | 106 | 77.9% | 106 | 30 |
| bloomSeason | 109 | 80.1% | 109 | 27 |
| flowerCharacteristics | 110 | 80.9% | 110 | 26 |
| foliageCharacteristics | 9 | 6.6% | 9 | 127 |
| fruitCharacteristics | 18 | 13.2% | 18 | 118 |
| pollinatorValue | 84 | 61.8% | 84 | 52 |
| wildlifeValue | 85 | 62.5% | 85 | 51 |
| toxicity | 30 | 22.1% | 30 | 106 |
| spacingFt | 76 | 55.9% | 76 | 60 |
| pruning | 11 | 8.1% | 11 | 125 |
| maintenance | 116 | 85.3% | 116 | 20 |
| seasonalMaintenance | 0 | 0% | 0 | 136 |
| regional | 123 | 90.4% | 123 | 13 |

## Notes

- Toxicity unknown remains unknown: no plant is shown as safe for lack of data.
- Regional status is per region; missing data is unknown, not non-native.
- `spacingFt` is an NC Extension planting-space-diameter hint, not
  center-to-center spacing and not mature spread.
- Sources are NC State Extension Plant Toolbox, Missouri Botanical Garden
  Plant Finder, and Oregon State University Landscape Plants, all recorded
  per plant with URL and access date.
