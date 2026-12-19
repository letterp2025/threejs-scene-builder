# Reusable Elements

[ELM-aged-film](ELM-aged-film/element.json) layers grain patches and scratches on a black plate. Use Screen to add it over another layer. Its optional `labels` override inherited Inspector captions. The [Film Wear example](../../sample-project/film-wear/scene.graph.json) drives the grain with a flicker clip.

Use `unpack FILE ID` to replace an element with its saved nodes in one project. The output child keeps the original instance ID. External links are remapped and a clip follows its child when all tracks target that same child with the same property names. Incompatible clips block the edit.

Use [ELM-noise-grain](ELM-noise-grain/element.json) as the example. Each `element.json` lists pinned atomic nodes, their property overrides and links. Map public property keys to child properties with `expose`. Select a child layer as `output`. The catalog derives property types, ranges and defaults. Schema 1 supports one level of composition with one public layer output.

STY-01 uses the migrated VPS [grain shader](../../cli/browser/grain.js). Two-pixel samples use nearest filtering. Shifting wrapped texture coordinates keeps the plate full frame. Use a sample size that divides both output dimensions.

[ELM-grain-patches](ELM-grain-patches/element.json) combines a grain layer, a grayscale noise mask and a composite over black. It starts as a still. `maskSeed` chooses the patch layout while `seed` chooses the speckles. `maskX` and `maskY` move the patches independently of the grain offsets. The existing grain flicker animation can target the element to move only the speckles and vary their brightness. See the [CLI walkthrough](../../cli/README.md#grain-patches).
