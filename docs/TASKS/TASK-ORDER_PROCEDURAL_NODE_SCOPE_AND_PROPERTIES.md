# Task Order: Procedural Node Scope and Property Coverage

- **Task ID:** THREEJS-LIBRARY-002
- **Status:** Implemented for the selected subset. Native desktop interaction review remains open.
- **Last updated:** 2026-12-19

## Implementation record

The [property matrix](../NODE_CAPABILITIES.md) covers all six phases and links the supported properties to the code. The library now has 21 nodes, three elements and two reusable animations. The CLI and desktop share the same schemas. Existing 1.0.0 composite, noise mask and grain instances gain the new defaults on load. The [user guide](../../USER_GUIDE.md#explore-the-visual-library) covers editable examples and unpacking.

The CLI rendered a chart of all 26 blend modes, the earlier grain patches graph and the Orange Grain, Film Wear, Orbit and Crystal examples. The [frame comparison](../NODE_CAPABILITIES.md#orange-grain-comparison) covers the peak Soft Light look. Exact Fusion parity remains unverified. The desktop passed an offline Cargo check. Manual Inspector and unpacking review remains open.

## Objective

Define a focused, maintainable roadmap for the visual nodes in the Three.js Scene Builder. Build a useful procedural graphics and compositing library without trying to reproduce every Fusion tool or expose every property in the changing Three.js API. Make the supported node capabilities and editable properties discoverable to both CLI users and the desktop Inspector.

## User workflow

1. Search the library or CLI for a visual operation, element, or animation.
2. Inspect its stable ID, inputs and outputs, supported properties, defaults, units, limits, and examples.
3. Assemble and configure it in the project graph JSON.
4. Validate and render using the shared runtime; property edits change graph data and do not create project-specific JavaScript or HTML.
5. Use an element to expose a small, useful control surface while retaining access to constituent node properties for advanced editing.

## Recommended node roadmap

### Focus first: procedural 2D visuals and compositing

- **Generators and textures:** solid/background, seeded noise, grain, gradients, and pattern sources.
- **Masks:** shape masks and procedural noise masks with useful coverage, scale, softness, and seed controls.
- **Composite:** extend the existing `NODE-composite` with a `blendMode` property for the complete documented Fusion Merge Apply Mode set. Start with **Soft Light** and compare it against the Orange Grain reference. Treat Fusion Merge Operation choices, additive/subtractive behavior, Z-depth merging, and foreground sizing as separate capabilities, not blend modes.
- **Film detail:** a dedicated scratches node or element, layered through the composite node.
- **Graphic building blocks:** vector shapes, text, transforms, and a selected set of color, blur, and glow operations.

Prefer one coherent operation per atomic node. Package proven combinations as `ELM` entries with curated exposed controls. Do not create nodes solely to mirror Fusion's catalog or Three.js classes one-for-one.

The Fusion 21.1 Apply Mode values to cover are: Normal, Screen, Dissolve, Darken, Multiply, Color Burn, Linear Burn, Darker Color, Lighten, Color Dodge, Linear Dodge, Lighter Color, Overlay, Soft Light, Hard Light, Vivid Light, Linear Light, Pin Light, Difference, Exclusion, Hue, Saturation, Color, Luminosity, Hypotenuse, and Geometric. Recheck the selected reference version when implementation begins.

### Focus next: selected motion and 3D capabilities

- Particles for visual jobs such as falling flakes and dust.
- A practical Three.js scene subset: cameras, common geometry, transforms, materials, lights, textures, and model import.
- Add capabilities when a concrete visual target demonstrates the need and the shared renderer can support them consistently.

### Defer or skip for now

- Footage analysis and repair: tracking, optical flow, paint/rotoscoping, object removal, and advanced keying.
- Deep compositing, stereo, VR, USD, broad metadata/time tools, and general third-party Fusion plug-in compatibility.
- The full Fusion tool inventory and one-to-one Fusion parity.
- A general BezierSpline or arbitrary user-authored keyframe editor. Existing reusable `ANM` entries and supported tracks remain separate from this node scope; plan general curve editing independently if needed.

The complete Fusion inventory and its rationale remain in the [Fusion node catalog](../STUDY/FUSION_NODE_CATALOG_AND_FOCUS.md). This roadmap is a prioritization guide, not a claim that deferred tools lack value.

## Three.js property coverage policy

"Complete Three.js properties" should mean a complete, documented contract for the deliberately supported Scene Builder subset, not an Inspector that dumps every Three.js field. Three.js is a broad, versioned rendering API; many fields are internal, derived, context-dependent, or do not make sense as artist-facing controls.

- Pin the Three.js runtime version and keep a capability matrix of supported node operations and exposed properties against that version.
- Define each property in the canonical library schema with a stable name, type, default, units where relevant, limits or allowed values, help text, and UI grouping.
- Expose a property only when the validator understands it and the shared renderer implements its behavior. Reject unknown or unsupported properties with a node/property-specific error.
- Organize controls as **Core**, **Advanced**, and, where justified, **Expert**. Keep element controls curated; expose node-level controls for deeper edits.
- Add property types and Inspector widgets deliberately as real nodes need them (for example enums, booleans, vectors, asset references, and animation-capable values). Do not add controls that only serialize but have no runtime effect.
- Make CLI catalog and inspection commands report the same property contract consumed by the GUI. The UI must not maintain a separate property catalog.
- Document unsupported or deferred capabilities in the roadmap/capability matrix rather than implying full Three.js or Fusion compatibility.

Property values and node connections belong to the scene's graph JSON. Reusable schemas and implementations belong to this repository's `library/` and shared runtime; the renderer implements each behavior once for all projects.

## Data ownership and storage

| Data | Owner and location |
|---|---|
| Atomic node definitions, property schemas, elements, and animations | This repository's canonical `library/` |
| Shared graph validation and Three.js behavior | This repository's CLI/runtime |
| Scene node instances, values, connections, and animation references | The owning project's graph JSON |
| Preview and rendered output | The owning project, as managed by the CLI |
| Video-production workflow and project structure | VPS; it references this builder and does not duplicate its library/runtime |

Keep stable library IDs and semantic versions. A compatible node revision should not require copying its implementation into each project.

## Requirements

- Library discovery provides enough information to understand and safely configure each supported node without inspecting its implementation source.
- Every serialized property has matching schema validation, Inspector presentation where applicable, and shared renderer behavior.
- `NODE-composite` blend modes are represented as validated data and implemented in the shared renderer. The documented Fusion Apply Mode choices are all discoverable; compatibility claims are based on verified compositing and color/alpha semantics.
- Soft Light has a reference comparison against the Orange Grain composition before the blend-mode extension is considered complete.
- New nodes solve a named visual job and have examples; useful node combinations are packaged as elements rather than duplicated implementations.
- Property updates do not produce a per-scene JavaScript or HTML source file.

## Boundaries

- Keep new controls tied to the shared manifest and renderer.
- Do not promise complete Three.js API coverage or complete Fusion parity.
- Do not add arbitrary controls without corresponding validation and renderer behavior.
- Do not fold animation curves into static properties. General BezierSpline/keyframe editing is a separate future task.
- Do not move VPS-owned project data or duplicate the canonical library in VPS.

## Implementation phases

1. **Capability inventory:** map existing nodes and property types to the pinned Three.js version; identify gaps in CLI discovery, validation, Inspector controls, and renderer support.
2. **Composite blend modes:** specify pixel/color-space and alpha behavior, add the validated `blendMode` contract, implement the documented Fusion Apply Mode set in shared code, and compare the Soft Light reference.
3. **Procedural 2D quality:** refine generator, grain, and mask controls against example frames; implement a dedicated film-scratch operation/element when its visual contract is clear.
4. **Graphic operations:** add selected shape, text, transform, color, blur, and glow nodes with examples and useful element wrappers.
5. **Selected 3D and motion:** add particles and common Three.js scene capabilities to meet named visual targets.
6. **Property and library documentation:** expose the same validated schemas through CLI and GUI, group controls by expertise, and update the capability matrix and user guide.

Phases can be split into separate implementation task orders when their scope is ready. This order does not require starting all phases together.

## Acceptance checks

- The catalog clearly marks capabilities as focus first, focus next, deferred, or skipped, with the rationale above reflected in its docs.
- A capability matrix identifies the pinned runtime version and maps every supported node/property to its schema, validation, UI representation, and implementation.
- Unsupported property IDs/types fail validation with actionable context; no property appears editable without renderer support.
- The `NODE-composite` schema documents a `blendMode` enum covering the selected Fusion Apply Mode list; each exposed mode has defined output behavior in the shared runtime.
- Soft Light output is reviewed against the Orange Grain reference, including the relevant color-space and alpha behavior; docs state any remaining compatibility limits.
- Core and advanced property groups remain discoverable through both CLI and GUI from the canonical schema.
- Example graphs demonstrate grain/mask/composite and at least one later visual operation without requiring custom per-scene scripts.
- Deferred Fusion categories, general curve editing, and unsupported Three.js APIs are not presented as implemented features.

## Related documents

- [Fusion node catalog and focus](../STUDY/FUSION_NODE_CATALOG_AND_FOCUS.md)
- [Three.js and Fusion procedural nodes](../STUDY/THREEJS_AND_FUSION_PROCEDURAL_NODES.md)
- [Three.js CLI node authoring task order](TASK-ORDER_THREEJS_CLI.md)
- [Grain evaluation](../EVALUATION.md)
- [CLI and graph format](../../cli/README.md)
