# Scene Builder property reference

Builder 0.1.0 uses Three.js 0.170.0. Run `node cli/main.js list` for the live matrix of entries and runtime versions. Run `node cli/main.js inspect NODE-composite` for one manifest with ports, labels, help, defaults, units, allowed values, limits and an example. The tables below describe the shipped controls. Each entry links to its canonical schema.

## From graph value to Inspector

[Catalog validation](../cli/catalog.js) applies the following rules to all rows. [Graph evaluation](../cli/graph.js) checks the resolved values again after links and animations. [Inspector fields](../gui/src/properties.js) use the same schema. Core fields are always visible. Expand Advanced or Expert to edit additional fields.

| Type | Validation | Editor |
|---|---|---|
| number | Finite, within inclusive bounds | Decimal input, optional number connection on visual nodes |
| integer | Whole number within bounds | Integer input |
| enum | Exact member of `choices` | Dropdown with readable labels |
| color | Six-digit sRGB hex including # | Color picker |
| string | One nonblank line within the length limit | Text input |
| asset | Existing relative path beneath the graph folder, PNG/JPEG for images, OBJ for models, or a supported video container | Path field and prompt on add |

## Supported entries

| Definition | Core | Advanced | Expert | Implementation |
|---|---|---|---|---|
| [NODE-background](../library/nodes/NODE-background/node.json) | `color` color, `style` enum, `endColor` color | `angle` number | — | [filters](../cli/browser/filters.js) |
| [NODE-blur](../library/nodes/NODE-blur/node.json) | `radius` number | — | — | [filters](../cli/browser/filters.js) |
| [NODE-camera-perspective](../library/nodes/NODE-camera-perspective/node.json) | `fov` number | `x` number, `y` number, `z` number | — | [mesh](../cli/browser/mesh.js) |
| [NODE-color-adjust](../library/nodes/NODE-color-adjust/node.json) | `brightness` number, `contrast` number, `saturation` number | — | — | [filters](../cli/browser/filters.js) |
| [NODE-composite](../library/nodes/NODE-composite/node.json) | `backgroundColor` color, `opacity` number, `blendMode` enum | `blendSpace` enum | — | [composite](../cli/browser/composite.js) + [blend](../cli/browser/blend.js) |
| [NODE-film-scratches](../library/nodes/NODE-film-scratches/node.json) | `count` integer, `length` number, `width` number, `color` color, `opacity` number | `angle` number, `seed` integer | — | [overlays](../cli/browser/overlays.js) |
| [NODE-glow](../library/nodes/NODE-glow/node.json) | `radius` number, `intensity` number | `threshold` number | — | [filters](../cli/browser/filters.js) |
| [NODE-image-file](../library/nodes/NODE-image-file/node.json) | `file` asset | — | — | [render](../cli/browser/render.js) |
| [NODE-video-source](../library/nodes/NODE-video-source/node.json) | `file` asset, `startFrame` integer, `sourceInSeconds` number, `durationFrames` integer | — | — | [graph timing](../cli/graph.js) + [media inspection](../cli/media/inspect.js); frame decoding is pending |
| [NODE-light-directional](../library/nodes/NODE-light-directional/node.json) | `color` color, `intensity` number, `fill` number | `x` number, `y` number, `z` number | — | [mesh](../cli/browser/mesh.js) |
| [NODE-mask-noise](../library/nodes/NODE-mask-noise/node.json) | `scale` number, `coverage` number, `softness` number | `detail` number, `seed` integer, `offsetX` number, `offsetY` number, `stretch` number | `octaves` integer | [composite](../cli/browser/composite.js) |
| [NODE-material-standard](../library/nodes/NODE-material-standard/node.json) | `color` color, `roughness` number | `metalness` number | — | [mesh](../cli/browser/mesh.js) |
| [NODE-mesh-box](../library/nodes/NODE-mesh-box/node.json) | `color` color, `size` number, `rotation` number, `x` number | — | — | [render](../cli/browser/render.js) |
| [NODE-mesh-obj](../library/nodes/NODE-mesh-obj/node.json) | `file` asset, `scale` number, `rotation` number | `pitch` number, `x` number, `y` number, `z` number | — | [mesh](../cli/browser/mesh.js) |
| [NODE-mesh-primitive](../library/nodes/NODE-mesh-primitive/node.json) | `geometry` enum, `scale` number, `rotation` number | `pitch` number, `x` number, `y` number, `z` number | — | [mesh](../cli/browser/mesh.js) |
| [NODE-particles-flakes](../library/nodes/NODE-particles-flakes/node.json) | `count` integer, `radius` number, `color` color, `speed` number, `wind` number, `opacity` number | `seed` integer | — | [overlays](../cli/browser/overlays.js) |
| [NODE-pattern](../library/nodes/NODE-pattern/node.json) | `style` enum, `color` color, `backgroundColor` color, `spacing` number | `angle` number | — | [filters](../cli/browser/filters.js) |
| [NODE-shape](../library/nodes/NODE-shape/node.json) | `shape` enum, `color` color, `width` number, `height` number, `x` number, `y` number | `angle` number, `feather` number | — | [filters](../cli/browser/filters.js) |
| [NODE-text](../library/nodes/NODE-text/node.json) | `text` string, `size` number, `color` color, `font` enum, `x` number, `y` number | `weight` enum | — | [overlays](../cli/browser/overlays.js) |
| [NODE-texture-grain](../library/nodes/NODE-texture-grain/node.json) | `backgroundColor` color, `grainColor` color, `sampleSize` integer, `threshold` number, `opacity` number | `seed` integer, `offsetX` number, `offsetY` number, `softness` number | — | [grain](../cli/browser/grain.js) |
| [NODE-transform](../library/nodes/NODE-transform/node.json) | `x` number, `y` number, `scale` number | `angle` number, `edges` enum | — | [filters](../cli/browser/filters.js) |
| [NODE-value-number](../library/nodes/NODE-value-number/node.json) | `value` number | — | — | [graph](../cli/graph.js) |
| [ELM-aged-film](../library/elements/ELM-aged-film/element.json) | `opacity` number, `coverage` number, `count` integer, `width` number, `scratchStrength` number | `offsetX` number, `offsetY` number, `seed` integer | — | [graph](../cli/graph.js) |
| [ELM-grain-patches](../library/elements/ELM-grain-patches/element.json) | `grainColor` color, `sampleSize` integer, `threshold` number, `opacity` number, `scale` number, `coverage` number, `softness` number | `seed` integer, `offsetX` number, `offsetY` number, `detail` number, `maskSeed` integer, `maskX` number, `maskY` number | — | [graph](../cli/graph.js) |
| [ELM-noise-grain](../library/elements/ELM-noise-grain/element.json) | `backgroundColor` color, `grainColor` color, `sampleSize` integer, `threshold` number, `opacity` number | `seed` integer, `offsetX` number, `offsetY` number | — | [graph](../cli/graph.js) |
| [ANM-grain-flicker](../library/animations/ANM-grain-flicker/animation.json) | `start` integer, `duration` integer, `seed` integer, `interval` integer, `range` integer, `depth` number | — | — | [motion](../cli/browser/motion.js) |
| [ANM-opacity](../library/animations/ANM-opacity/animation.json) | `start` integer, `duration` integer, `dOpacity` number | — | — | [timeline](../cli/timeline.js) and [motion](../cli/browser/motion.js) |
| [ANM-rotate](../library/animations/ANM-rotate/animation.json) | `start` integer, `duration` integer, `degrees` number | — | — | [motion](../cli/browser/motion.js) |
| [ANM-transform-2d](../library/animations/ANM-transform-2d/animation.json) | `start` integer, `duration` integer, `dx` number, `dy` number, `dScale` number, `dAngle` number | — | — | [motion](../cli/browser/motion.js) and [filters](../cli/browser/filters.js) |

The [shared renderer](../cli/browser/render.js) prepares resources and connects passes. An element forwards its exposed fields to child nodes as recorded in `expose`. Use **Unpack into nodes** for the other fields. A number link overrides the stored local value. Integer, color and enum fields accept local values only. Timeline clips use the [track evaluator](../cli/timeline.js).

## Compositing

Use `foreground`, `background` and optional `mask` layers. Without a background layer the node uses `backgroundColor`. An empty foreground leaves the background intact. Foreground image alpha, mask brightness and `opacity` multiply to set coverage. A mask scales opacity by its linear luminance. The output is opaque. Screen works well for adding white features on black, while a shape mask lets a solid foreground color show through only inside its outline. `NODE-image-file`, `NODE-transform` and `NODE-color-adjust` preserve source alpha for this use.

The [blendMode choices](../library/nodes/NODE-composite/node.json) cover the 26 Apply Modes in the [Fusion study](STUDY/THREEJS_AND_FUSION_PROCEDURAL_NODES.md#priority-decision-fusion-style-merge-modes-before-spline-editing). `linear` is the default for blending and opacity. `srgb` converts both colors for the blend and opacity calculation, then returns to linear light. Results are bounded to the display range. Dissolve selects a foreground pixel using a stable spatial threshold. Hue, saturation, color and luminosity use luminance-preserving channel adjustments. Hypotenuse uses the square root of the sum of squares, and Geometric uses the square root of the product.

### Orange Grain comparison

The [Orange Grain graph](../sample-project/orange-grain/scene.graph.json) captures the peak of the reference pulse at 1920 × 1080. Its orange base uses the decoded flat frame. Soft Light in sRGB at 0.22 opacity blends a blurred grain field that fades toward white. These are measurements of the rendered PNG against frame 12 of the original 24 fps MP4. Values use 8-bit RGB.

| Measurement | Original MP4 | Builder PNG |
|---|---:|---:|
| Mean RGB | 253.51, 93.78, 4.46 | 254.00, 93.51, 5.52 |
| Green mean, left quarter | 88.00 | 88.80 |
| Green mean, right quarter | 97.57 | 97.61 |
| Green standard deviation, left quarter | 4.13 | 3.96 |
| Green standard deviation, right quarter | 0.53 | 0.76 |

The gradient and local contrast are close. The PNG has slightly more blue and less red variation. This comparison covers the finished look of one opaque frame. Compression, color conversion and the different noise generator limit what it establishes about the pixel formula. The graph holds peak strength throughout. It omits Fusion's expression and spline. All 26 modes rendered in a strip chart, with only Soft Light compared against a Resolve render.

## Verified sample combinations

- [Last Light](../sample-project/last-light/README.md#pan-the-cloud) retained six colors and a 4 × 4 grid across the original 96 frames. Adding a 24 px pan between the cloud composite and Lighten moved both rectangles together. Fractional positions introduced two extra colors at frame 2. Neither linear motion nor grain offsets snap to the grid.
- [The Unsent Letter](../sample-project/unsent-letter/README.md#try-a-flat-push) uses `ANM-rotate` on a UV-mapped OBJ card for a perspective turn. Outputting the image's transform directly with `dx=-48 dScale=0.12` enlarged the envelope without mesh lighting or black borders. The whole print moves as one layer.

For [2D motion](../library/animations/README.md#pan-zoom-and-turn-a-layer), target `NODE-transform`. The image node only exposes `file`. A clip reserves X, Y, scale and angle even when a delta is zero. The transform remains opaque. Exposed areas use black fill or wrap the source, with no automatic crop.

## Limits and priorities

- **Available now** — Procedural layers, masks, opaque compositing, text, 2D effects, deterministic flakes, a perspective camera, directional lighting, standard material, texture input, primitive meshes and static OBJ faces. Angles are degrees. Positive X goes right and positive Y goes up in 2D. Gaussian radius is capped at 16 pixels. Browser font availability affects titles.
- **Consider next** — Additional mesh formats, lights, materials and property types when a scene needs them. Each new mesh node renders an independent depth pass over a flat background. OBJ is centered and normalized, ignores MTL and needs UVs for texture mapping. The original box chain retains its shared depth pass.
- **Deferred** — Arbitrary keyframes, BezierSpline editing, transparent layer compositing, Merge operations, Z-depth merge and comprehensive color management need separate designs. Reusable animation clips remain available.
- **Outside this scope** — Tracking, paint, roto, keying, optical flow, deep images, stereo, VR, USD, Fusion plug-ins and automatic access to the entire Three.js API. See the [catalog and rationale](STUDY/FUSION_NODE_CATALOG_AND_FOCUS.md).
