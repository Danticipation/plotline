# General billboard PNGs

Put your hand-made billboard images in this folder.
Each file is one PNG (transparent background). The app picks the closest one for each plant.

## Files to add

| File name | Used for | Examples |
|---|---|---|
| `deciduous-tree.png` | broad / open leafy trees | oak, magnolia, honeylocust |
| `columnar-tree.png` | tall narrow evergreens | Italian cypress, juniper column |
| `conifer-pine.png` | pines, spruce, cedar, fir | ponderosa pine, blue spruce, cedar |
| `rounded-shrub.png` | round bushes | hydrangea, blueberry, shrub mound |
| `upright-hedge.png` | clipped / upright shrubs | boxwood, holly hedge |
| `flowering-perennial.png` | flowers and soft perennials | lavender, salvia, hosta |
| `ornamental-grass.png` | grasses | feather reed, fountain grass |
| `groundcover-mound.png` | low groundcovers | thyme, sedum, moss |
| `vine.png` | vines / climbers | grape, muscadine |
| `small-ornamental-tree.png` | small decorative trees | Japanese maple, redbud, dogwood, fruit tree |
| `desert-succulent.png` | agave / yucca / ocotillo | agave, red yucca, ocotillo |
| `cactus.png` | true cacti | saguaro, golden barrel, prickly pear |

## How routing works

For each plant the 3D preview tries images in this order:

1. **Per-plant override** (code only) — special case like `japanese-maple`.
2. **Plant-id folder** — `public/textures/trees/<plant-id>/billboard.png` (a custom image for one plant).
3. **Archetype folder** — `public/textures/trees/<archetype>/billboard.png` (shared by plants with the same shape).
4. **General category PNG** — a file from this folder (the closest match).
5. **`_default`** — `public/textures/trees/_default/billboard.png`.
6. **Procedural shape** — drawn by code if no image loads (never a black sphere).

## Mapping rules (plant -> general file)

| General file | Archetypes (shape) | Plant kinds (backup rule) |
|---|---|---|
| `deciduous-tree.png` | broad-oak, open-canopy, round-magnolia | tree |
| `small-ornamental-tree.png` | lace-maple, ornamental-flower, fruit-tree | edible (height >= 8 ft) |
| `conifer-pine.png` | upright-pine, spreading-cedar | evergreen |
| `columnar-tree.png` | columnar-cypress | (none; evergreen fallback is conifer-pine) |
| `rounded-shrub.png` | shrub-mound, edible-bush | shrub, edible (height < 8 ft) |
| `upright-hedge.png` | clipped-hedge | — |
| `flowering-perennial.png` | perennial-clump | perennial |
| `ornamental-grass.png` | ornamental-grass | grass |
| `groundcover-mound.png` | groundcover | ground |
| `vine.png` | vine | — |
| `desert-succulent.png` | desert-spike (not cactus) | — |
| `cactus.png` | name/latin contains cactus, barrel, prickly pear, saguaro | — |

If you crop a PNG, tell me. The plant's width is set in `data/plants.v1.json` and must match the PNG shape, or the image looks stretched.

To change which general file a shape uses, edit `GENERAL_BY_ARCHETYPE` in `src/lib/yard-preview-billboard-spec.ts`.
To give one plant its own image, add `public/textures/trees/<plant-id>/billboard.png` and run `node scripts/sync-billboard-manifest.mjs`.
