# Reusable Elements

Use [ELM-noise-grain](ELM-noise-grain/element.json) as the example. Each `element.json` lists pinned atomic nodes, their property overrides and links. Map public property keys to child properties with `expose`. Select a child layer as `output`. The catalog derives property types, ranges and defaults. Schema 1 supports one level of composition with one public layer output.

STY-01 uses the migrated VPS [grain shader](../../cli/browser/grain.js). Two-pixel samples use nearest filtering. Shifting wrapped texture coordinates keeps the plate full frame. Use a sample size that divides both output dimensions.
