# Three.js, Fusion, and Our Procedural Node System

**Study date:** 2026-12-19

**Purpose:** Clarify how Three.js and DaVinci Resolve Fusion relate to this project, what node properties should do, and a realistic feature boundary. This is a design study, not an implementation task.

## Short answer

The current editor borrows the *interaction model* of Fusion: a searchable library, connected processing nodes, a preview, an inspector and a timeline. Its rendering engine is Three.js. These roles are related but not interchangeable.

Three.js is a programmable rendering library. A Three.js scene is assembled from objects such as geometry, materials, cameras and lights, then rendered. It also supports shader-based image effects and post-processing chains. Fusion is a mature compositing application whose nodes, per-node controls, viewers, animation editors and reusable macros are packaged into an artist-facing workflow. [Three.js scene basics](https://threejs.org/manual/pages/creating-a-scene.html), [Three.js post-processing](https://threejs.org/manual/pages/post-processing.html), [Fusion 21 Reference Manual](https://documents.blackmagicdesign.com/UserManuals/Fusion21_Manual.pdf#page=8)

We can build a useful, broad visual creation system on Three.js and can mirror many of Fusion's workflow ideas. Full Three.js API coverage or one-to-one Fusion feature parity is a much larger and less useful target than a focused, well-designed library for the visuals this workflow needs.

## How the pieces relate

| Piece | What it does | Role in this project |
|---|---|---|
| Three.js | Runs the actual rendering operations: meshes, textures, shaders, cameras, lights and render passes | Shared rendering engine |
| Node definition (`NODE`) | Names one operation and describes its ports and editable properties | A reusable operation the graph can instance |
| Element (`ELM`) | Packages nodes, links and selected public controls into one reusable effect | A compact, artist-friendly building block, similar in spirit to a Fusion macro |
| Animation (`ANM`) | Describes how graph properties vary over frames | Reusable motion behavior |
| Project graph JSON | Stores settings, library references, chosen values, connections, animation instances and output | The scene-specific editable recipe |
| Fusion | Provides a complete compositing workspace, node library, viewers, animation editors, media integration and rendering workflow | A useful workflow reference and potential downstream finishing tool |

Three.js itself does not provide Fusion's ready-made Inspector or node graph. The Scene Builder supplies those layers around the Three.js runtime.

## What the current screenshot represents

The screenshot shows `grain`, `patches` and `blend` connected in a graph. The selected `grain` card shows the controls for the `NODE-texture-grain` instance. Its output is routed into `blend`, which is the selected scene output. The `patches` node supplies a grayscale mask that controls where the grain is visible.

Today, those controls already have working rendering behavior:

- **Grain:** background color, grain color, offsets, opacity, sample size, seed and threshold.
- **Noise mask:** scale, coverage, softness, detail, seed and offsets.
- **Composite:** background color and opacity, plus foreground, background and optional mask inputs.

The manifests describe the properties; shared JavaScript creates and updates their shader behavior. For example, grain is a seeded `DataTexture` rendered with a `ShaderMaterial`, and the mask and composite are shader-backed full-frame layers. The graph evaluator validates the data and turns the connected graph into operations for the renderer. Relevant code is in [`catalog.js`](../../cli/catalog.js), [`graph.js`](../../cli/graph.js), [`grain.js`](../../cli/browser/grain.js), [`composite.js`](../../cli/browser/composite.js) and [`render.js`](../../cli/browser/render.js).

This is an early, narrow implementation. The catalog currently accepts six implementation keys: number, grain, box, image, noise mask and composite. The 3D box path uses a fixed camera and fixed lights. Animations are predefined tracks such as grain flicker and rotation; there is no general keyframe or spline editor yet. The renderer can produce PNG stills and frame sequences, but it is not a video editor. These are current project boundaries, not limits of Three.js.

## Should the Inspector have more properties?

Yes, when a control represents a distinct, useful visual choice and the renderer can honor it. Adding a property value to a graph does not create or compile custom JavaScript for that scene. The graph is re-evaluated and the shared renderer uses the new value. When we introduce a behavior the renderer does not yet implement, we add that behavior once to the shared runtime and describe its controls in the library.

The Inspector should not show every possible Three.js setting at once. A node with dozens of ungrouped fields is hard to use, even if every field is technically useful. Fusion's macro workflow offers a good precedent: select which internal controls are public, give them clear names, choose their order, and group or nest less common controls. [Fusion macro controls](https://documents.blackmagicdesign.com/UserManuals/Fusion21_Manual.pdf#page=167), [Fusion templates and macro parameters](https://www.blackmagicdesign.com/products/fusion/)

For our Inspector, a useful progression would be:

1. **Core:** the small set of controls needed for a good result.
2. **Advanced:** optional controls in named, collapsible sections.
3. **Expert:** low-level controls available on the atomic node or in a dedicated advanced section.

An element should expose only the controls most users need. The internal graph and expert controls can remain available by opening or editing its constituent nodes.

### Useful controls for this grain-and-patch study

The existing values already control color, density, speckle size, opacity, threshold, patch coverage, patch scale and softness. Candidate additions should address an identifiable gap:

| Area | Possible controls | Why they may help |
|---|---|---|
| Grain pattern | Noise distribution, monochrome versus colored grain, threshold softness | Change the character of the speckles without rebuilding a whole element |
| Patch shape | Octave count, roughness, independent X/Y scale, rotation or warp amount | Make patches broader, stretched, less smooth or more irregular |
| Composite | Blend mode, foreground/background inputs, mask behavior | Give users control over how a generated layer combines with a plate |
| Film scratches | Scratch count, length, width, angle, brightness, seed and temporal movement | Scratches are a separate visual operation; they should be a new node or element rather than many fields on `grain` |
| Falling flakes | Count, size range, direction, speed, wind, lifetime and seed | Snow-like motion is a particle behavior, not just a grain opacity change |

These are candidates for experiments, not a commitment to add every field. A property should be added after a visual target demonstrates its value. For example, test whether `octaves` materially improves the mask before exposing it, and test a separate `NODE-film-scratches` with a few reference frames before defining its full interface.

### Property UI capabilities to add as the library grows

The current property form is flat and handles numeric, color and text inputs. A larger visual library will need a richer description and UI for properties: sections, order, advanced/hidden status, help text, enumerated choices, booleans, vectors, asset selection and animation-capable values. The graph validator must understand each type before the editor presents it. Showing a dropdown for a value that the CLI/runtime cannot validate consistently would make the graph fragile.

## Can we implement all of Three.js?

Three.js is a general-purpose rendering library with a wide and changing API. It exposes low-level operations rather than a single standardized set of artist controls. In principle, code can be written to reach a large portion of its capabilities. In practice, exposing every class, option, addon and shader as a polished node system would be a large product of its own and would make the Inspector and versioning difficult to maintain.

A more realistic goal is to support a **deliberate Three.js subset** that covers selected visual jobs:

- 2D image layers, procedural textures, masks, transforms, compositing and post-processing.
- 3D scenes with cameras, common geometry, imported models, materials, lights and transforms.
- Practical animation and particle systems for motion graphics and procedural backgrounds.
- Consistent still and frame-sequence rendering with project dimensions and frame rate.

Three.js post-processing already illustrates why nodes are a natural fit: a scene can be rendered to a target, then processed through ordered passes such as bloom, film grain, blur or color adjustment. We can represent selected passes as reusable graph operations while keeping their implementation in shared code. [Three.js post-processing pipeline](https://threejs.org/manual/pages/post-processing.html)

## Can we mirror DaVinci Resolve Fusion?

We can mirror important **workflow patterns**: connected nodes, typed ports, per-node controls, a preview, a timeline, keyframe/spline editing, reusable groups and curated controls. Fusion's reference manual describes nodes as image-processing tools with adjustable and animatable parameters; it also describes node trees saved as compositions, with separate Node, Keyframes and Spline editors. [Fusion node and composition model](https://documents.blackmagicdesign.com/UserManuals/Fusion21_Manual.pdf#page=8), [Fusion keyframe and spline workflow](https://documents.blackmagicdesign.com/UserManuals/Fusion21_Manual.pdf#page=44)

We should not promise a one-to-one Fusion replacement. Fusion includes a large established toolset for compositing, keying, tracking, paint, rotoscoping, particles, 3D integration and professional timeline/media workflows. Reproducing all of that would mean building and maintaining a full compositing application. Our project can focus on fast, scriptable procedural visuals, export stills or frame sequences, and let Resolve/Fusion handle broader editing and finishing where useful. [Blackmagic Fusion feature overview](https://www.blackmagicdesign.com/products/fusion/), [Fusion 21 feature comparison](https://www.blackmagicdesign.com/uk/products/fusion/compare)

The same graph concepts do not make the two project formats directly interchangeable. Our library IDs, property types, shader implementations and animation rules belong to this runtime. A practical bridge is rendered media, plus portable assets and clear project settings; a future interchange format would need its own design.

## Recommended design direction

1. **Keep graph values as data.** Property edits update the project graph. They do not write one-off JavaScript files.
2. **Implement each behavior once.** A new operation adds shared renderer support and a versioned library definition. All projects then reference it by stable ID and version.
3. **Keep atomic nodes precise.** A node should represent one coherent operation with typed inputs, outputs and properties.
4. **Use elements as the polished control surface.** Bundle a useful graph and expose a short, curated set of controls, like a Fusion macro.
5. **Organize the Inspector before it grows.** Add grouped core and advanced sections, then richer control types as the library needs them.
6. **Build towards demonstrated visual goals.** A film-scratch element, falling flakes, a soft glow or a title treatment are clearer product targets than “all Three.js features.”
7. **Use Fusion as a reference and companion.** Borrow its graph, inspector and animation ideas; keep it available for editing and compositing jobs this builder does not target.

## Sources

- Three.js Manual, [Creating a scene](https://threejs.org/manual/pages/creating-a-scene.html) and [Post processing](https://threejs.org/manual/pages/post-processing.html).
- Blackmagic Design, [Fusion 21 Reference Manual](https://documents.blackmagicdesign.com/UserManuals/Fusion21_Manual.pdf) and [Fusion product page](https://www.blackmagicdesign.com/products/fusion/).
- This repository's current runtime pins Three.js `0.170.0` in [`package.json`](../../package.json). The concepts above describe the architecture; any implementation should be checked against that pinned runtime before adoption.
