# Tree billboard textures (yard View)

Image-based trees use a **camera-facing PNG sprite** in the 3D yard View. Catalog **trees, evergreens, and tall edibles** (8 ft+) use billboards when a matching PNG is committed; everything else stays on procedural meshes.

## Replacing art (usually no code change)

**Per species** (highest priority):

`public/textures/trees/<plant-id>/billboard.png`

Example — Japanese maple (also has an explicit override in code):

`public/textures/trees/japanese-maple/billboard.png`

**Shared silhouette for many catalog plants** (same 3D archetype):

`public/textures/trees/<archetype>/billboard.png`

Example — all lace-maple archetype plants (vine maple, red maple, etc.) once you add:

`public/textures/trees/lace-maple/billboard.png`

**Fallback for any tree without its own file:**

`public/textures/trees/_default/billboard.png`

After adding or replacing PNGs, run `node scripts/sync-billboard-manifest.mjs` — also runs automatically at **`npm run dev`** and during **`npm run typecheck`** — then reload the app if the dev server was already running.

## PNG requirements

- **Format:** PNG with an **alpha channel** (straight or premultiplied; the material uses `transparent` + `alphaTest` ~0.5).
- **Dimensions:** **Power-of-two** width and height (e.g. 256×512, 512×512) for reliable GPU filtering.
- **Framing:** Silhouette centered horizontally; **bottom of the trunk on the bottom row of the image** so the plane sits on the ground when scaled to catalog `heightFt` / `spreadFt`.
- **Content:** One tree per file; avoid baked-in ground shadow unless you want it painted in.

Regenerate the committed Japanese maple placeholder with:

`node scripts/generate-japanese-maple-billboard.mjs`

User-facing scaling and art workflow: Project docs `docs/yard-view/billboard-tree-art.md`.