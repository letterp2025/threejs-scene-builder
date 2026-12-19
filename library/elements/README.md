# Reusable Elements

Use [ELM-noise-grain](ELM-noise-grain/element.json) as the example. Each `element.json` lists pinned atomic nodes, their property overrides and links. Map public property keys to child properties with `expose`. Select a child layer as `output`. The catalog derives property types, ranges and defaults. Schema 1 supports one level of composition with one public layer output.

STY-01 uses the migrated VPS [grain shader](../../cli/browser/grain.js). Two-pixel samples use nearest filtering. Shifting wrapped texture coordinates keeps the plate full frame. Use a sample size that divides both output dimensions.

[ELM-grain-patches](ELM-grain-patches/element.json) combines a grain layer, a grayscale noise mask and a composite over black. It starts as a still. `maskSeed` chooses the patch layout while `seed` chooses the speckles. `maskX` and `maskY` move the patches independently of the grain offsets. The existing grain flicker animation can target the element to move only the speckles and vary their brightness. See the [CLI walkthrough](../../cli/README.md#grain-patches).
