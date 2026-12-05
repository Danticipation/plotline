# Tree billboard textures (View pilot)

Image-based trees use a **camera-facing PNG sprite** in the 3D yard View. Only catalog species wired in code use this path; everything else keeps procedural meshes.

## Replacing art (no code change)

Drop a replacement PNG at:

`public/textures/trees/japanese-maple/billboard.png`

Reload the app (hard refresh if the browser cached the old file).

## PNG requirements

- **Format:** PNG with an **alpha channel** (straight or premultiplied; the material uses `transparent` + `alphaTest` ~0.5).
- **Dimensions:** **Power-of-two** width and height (e.g. 256×512, 512×512) for reliable GPU filtering.
- **Framing:** Silhouette centered horizontally; **bottom of the trunk on the bottom row of the image** so the plane sits on the ground when scaled to catalog `heightFt` / `spreadFt`.
- **Content:** One tree per file; avoid baked-in ground shadow unless you want it painted in.

Regenerate the committed placeholder with:

`node scripts/generate-japanese-maple-billboard.mjs`