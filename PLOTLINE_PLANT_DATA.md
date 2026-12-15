# PLOTLINE_PLANT_DATA

Standards for plant facts in `data/plants.v1.json` (Phase Two).

## Approved sources

Use named, stable sources. Prefer:

- USDA PLANTS Database (plants.usda.gov) — identity, native range, invasive status.
- USDA NRCS plant guides and fact sheets — growth, soil, water, wildlife use.
- State university extension services (e.g. university extension plant pages) — conditions, care, toxicity.
- NC State Extension Gardener Plant Toolbox — toxicity, wildlife value, landscape use.
- Missouri Botanical Garden Plant Finder — conditions, bloom, maintenance.
- ASPCA toxic plant list — dog and cat toxicity.

A source counts only when it names the plant (common or botanical name) and states the fact.

## Licensing

- Record only facts, not copied prose. Short paraphrase in our own words.
- Do not copy tables, images, or long descriptions from a source.
- Keep the source URL or reference with each fact group in the `sources` field.
- If a source forbids reuse, do not use it.

## Verification standards

- A fact is `verified` only when a named source states it for this plant.
- A fact with no source, or only model knowledge, is `unverified` at best and normally left empty.
- Never invent values. Empty means unknown.
- Absence of a value never means false: unknown native status is not non-native; missing toxicity is not safe.
- Mark a source `conflicting` when sources disagree; do not pick a winner silently.

## Geographic applicability

- Regional facts are per-region objects in `regional[]`. One plant may have many regions.
- Always note the region a fact applies to (`geography` on a source, `region` on a regional entry).
- A fact true in one region is unknown in another until sourced.

## Conflicting sources

- Record both claims and mark the source `conflicting`.
- Leave the field empty or keep both regional entries. Never average or guess.
- Flag conflicts for human review in the pilot/full-catalog reports.

## Toxicity wording

- `non-toxic` means only: this named source lists no toxicity for that group.
- It is never a blanket guarantee of safety for people or pets.
- Always store a `note` with severity and scope (for example "low-severity poison per NC Extension").
- Missing toxicity data stays absent and displays as unknown, never as safe.

## Spacing semantics

- NC Extension "Planting Space Diameter" is a mature-size space class (diameter of ground the plant may occupy), not a recommended center-to-center spacing.
- `spacingFt` stores the upper bound of the stated diameter class as a size hint. It is not a converted center-to-center recommendation.
- When a source lists multiple classes or "more than N", `spacingFt` stays absent rather than guessing.
- Never derive plant spacing from mature spread; the two are different measurements.

## Missing information

- Leave the field absent. Do not fill with a guess or a relative's value.
- Missing values must not hide a plant from search or change its suitability verdict.
- Toxicity unknown must never display as safe.

## AI-assisted research

- AI may locate candidate sources and organize findings.
- Every stored fact needs a named source from the approved list.
- Model memory alone is not a source. If no source was read, the fact stays empty.

## Required attribution

Each populated fact group needs a `sources[]` entry with:

- `org` — source organization name.
- `url` — URL or reference when available.
- `accessed` — ISO date read, when known.
- `facts` — catalog field names this source supports.
- `geography` — region the source covers, when relevant.
- `status` — `verified`, `unverified`, or `conflicting`.

Completeness counts only `verified` values. Unknown and conflicting values are reported separately.
