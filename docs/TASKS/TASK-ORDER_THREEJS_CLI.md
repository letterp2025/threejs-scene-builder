# Task Order: Three.js CLI Node Authoring

**Task ID:** THREEJS-CLI-001 | **Status:** Initial CLI and Tauri implementation | **Last updated:** 2026-12-19

## Implementation record

See the [CLI reference](../../cli/README.md), [desktop instructions](../../gui/README.md) and [grain evaluation](../EVALUATION.md). The following sections preserve the original requirements and implementation sequence. The current implementation uses direct graph interpretation, JSON manifests, shared JavaScript operations and Tauri subprocess calls. The migrated grain is a single-node element. The desktop uses PNG snapshots. Human interaction review remains open.

## Objective

Design a standalone Three.js scene-building project, currently named `THREEJS_SCENE_BUILDER`, with a CLI command called `threejs-cli`. The project contains the CLI/runtime and its reusable `NODE`, `ELM`, and `ANM` library. An AI agent or person should be able to use the CLI to discover graph entries, inspect properties and ports, assemble a scene graph, validate it, preview it, and render a still or timed output. The scene-specific source should be a JSON node graph; users should not need to write a JavaScript or HTML file for each scene.

The CLI is the first complete authoring and render interface. After its graph operations, validation, and rendering workflow are usable, a Tauri desktop GUI will provide node discovery, property editing, preview, and timeline interaction through the same API. The GUI is a secondary client; it must not become a prerequisite for scene creation. The graph and its values must remain editable and reproducible after the GUI closes.

## Terminology and recommended direction

This approach is commonly called **node-based procedural authoring** or **node-based programming**. When nodes have typed inputs and outputs connected by edges, the structure is also a **typed dataflow graph**. It is different from a Three.js **scene graph**, which is the runtime hierarchy of objects that Three.js renders.

Use one composable graph model with three reusable levels:

- **Node (`NODE-...`):** a building block with typed inputs/outputs and editable properties, such as creating geometry, applying a material, generating noise, or changing a value over time.
- **Element (`ELM-...`):** a reusable compound node: a previously assembled and reviewed subgraph that creates a visual object, layer, texture, or effect. It exposes a useful set of properties and ports while hiding internal wiring when reused. An element can contain one node when that is the cleanest implementation; it does not need artificial extra nodes.
- **Animation (`ANM-...`):** a reusable time-driven node graph or track bundle that changes one or more exposed element properties over time. It declares which target properties or ports it supports. A simple motion can be one node or a small set of tracks; more involved choreography can be a saved subgraph.

A **scene** combines element instances, animation instances, and any supporting nodes into a project-owned graph. Keep the catalogs distinct for discovery and ownership, while allowing all three kinds to compose through the same graph and CLI. Existing code-backed elements or animations can be wrapped as compound graph entries during migration; do not duplicate their implementations just to fit the model.

Treat the editable graph as a versioned scene specification and the only scene-specific source of truth. The CLI loads prebuilt node implementations from the node library, validates the graph, and uses a shared Three.js runtime to build and render the scene. Do not require or emit a hand-maintained JavaScript or HTML file per scene. Each reusable node still needs an implementation somewhere in the tool or node library; that implementation is authored once per node type and then configured through graph JSON. If Three.js rendering needs a browser context, the tool may own one generic HTML host internally. A technical spike should prove this graph-driven runtime and decide whether it needs transient compilation internally; such compilation must not create a second editable scene source. Building the same graph with the same pinned versions and time must be reproducible.

### Library recommendation

Keep the CLI/runtime and reusable library in one standalone repository so their graph schema and versions can evolve together. The repository layout is provisionally `cli/` for the runnable tool and `library/nodes/`, `library/elements/`, and `library/animations/` for reusable content. VPS remains a separate video workflow and project-data system that may consume the toolchain through an explicit integration later.

- The standalone repository's `library/nodes/` holds reusable atomic operations: stable IDs, typed ports, property schemas, implementation/version information, examples, and docs.
- Its `library/elements/` holds reusable compound visual graphs, styles, and exposed properties. The migrated grain entry lives in the standalone library. VPS retains its external catalog reference.
- Its `library/animations/` holds reusable time-driven graphs or tracks, target-property bindings, and Three.js implementations. Existing VPS motion recipes stay in VPS until individually reviewed for compatibility and migration.

Do not copy an element or animation into the node library just to make it available to a graph. Let a scene instantiate an `ELM-...` compound graph or attach an `ANM-...` motion graph to compatible exposed properties. Use an adapter/reference node only when an existing code-backed library entry needs a bridge to the graph runtime. Preserve existing IDs, and expose only animation implementations that are compatible with Three.js or have a clearly specified conversion.

### Naming proposal

Use stable node IDs shaped like `NODE-<domain>-<name>`, with a package folder per node. For example:

```text
library/nodes/
`-- NODE-geometry-box/
    |-- node.json          # ID, version, description, ports, property schema
    `-- (examples and limits are inline in node.json)
```

Keep the node's semantic version in its metadata rather than changing its ID for every compatible revision. Node implementation files define reusable behavior; scene authors configure node instances through graph JSON and do not write one-off scripts. Use property labels, types, defaults, units, valid ranges, and help text in the schema so both an AI and the GUI can understand safe edits. Keep graph instance IDs separate from reusable node definition IDs. Finalize the exact schema and naming in the technical spike before adding many nodes.

Use `NODE-...` for atomic operations, existing `ELM-...` IDs for saved visual subgraphs, and existing `ANM-...` IDs for saved motion graphs/tracks. Each compound entry should publish its exposed properties and ports, internal node/version references, and compatible target types. The exact element and animation manifest filenames can be settled with the graph schema; keep their public IDs stable.

## Expected user workflow

1. List, search, or browse the node catalog and read a node's documentation, ports, properties, version, and examples.
2. Create a scene graph and add instances of selected node definitions.
3. Set or revise a node's properties by name, with schema validation and clear units/defaults.
4. Connect compatible output and input ports; request graph validation to find missing values, incompatible types, broken references, unsupported nodes, or cycles where cycles are disallowed.
5. Build, preview, or render the graph from CLI commands and receive readable errors tied to the node and property that caused them. Save the graph JSON as the editable source; the CLI manages any internal runtime artifacts.
6. After the CLI workflow is established, open the same graph in the Tauri GUI to browse nodes, inspect the graph, adjust supported properties, see a Three.js preview, and inspect or edit animation timing through a timeline.
7. Rebuild or render a selected frame from absolute time so the same frame can be recreated independently of preview playback order.

The CLI and Tauri GUI should use the same documented API. The GUI must not maintain a separate node catalog, graph format, validator, or builder. For the first GUI version, graph connection editing can remain CLI/API-driven if that keeps the interface small; property editing, preview, and timeline visibility should still use the shared API.

## AI-driven iterative authoring workflow

Use this loop to create a scene and refine it from visual feedback:

1. Start with a video project folder and ask the CLI to create a scene graph JSON in that project's visual implementation area. Keep the exact project path configurable; do not put project-specific paths in the public node library.
2. Search the node catalog and inspect candidate node definitions, their property schemas, ports, examples, and compatibility. The AI should be able to discover the whole usable library through CLI queries rather than reading implementation files by hand.
3. Add the selected node instances to the project's graph, set properties, and connect ports through CLI operations. Each operation updates the same graph JSON. The CLI returns structured results and actionable validation errors.
4. For example, a flickering grain scene could instantiate the existing grain element (`ELM-noise-grain`) and attach a saved grain-motion graph (`ANM-...`) built from suitable seeded motion nodes for opacity and position. The animation declares that it targets those grain properties. The graph should state the seed, position range, update interval, flicker timing, and render time base. Random-looking motion must be deterministic for a given seed and frame/time so a preview can be reproduced and a requested video frame does not depend on playback order.
5. Ask the CLI to validate the graph, then render a PNG preview at a requested time. The CLI writes the image to a project-local preview path and returns that path and a machine-readable graph/build summary. A normal preview should show the clean scene; a separate optional debug preview may mark node bounds, IDs, or a selected node.
6. The AI inspects the rendered image and the graph/node summary, decides which values or connections need adjustment, and uses the CLI to update the same JSON. It renders again and repeats until the result is accepted.
7. Once the look is approved, ask the CLI to render the required still, frame range, or timed output using the same graph and deterministic time evaluation.

The intended loop is therefore **search nodes → edit graph JSON through CLI → validate → render image → inspect image and graph → revise**. Do not require the AI to create a custom script or HTML page between these steps.

## CLI and localhost boundary

Make the CLI command the primary AI interface. It should work as a process the AI invokes for one operation at a time and provide structured JSON results as well as readable errors. On Windows it may be distributed as a `.exe` command wrapper, but the public command and its packaging are implementation choices; the authoring contract should not depend on a particular binary format.

Treat localhost as an optional way to keep a preview session or GUI connected to the same core API, not as a prerequisite for graph editing. A preview/render command may start and manage whatever internal renderer host it needs, write the requested image, and exit. Decide during CLI/API design whether the Tauri GUI should invoke structured CLI commands or connect to a persistent local service. If a service is added, it must use the same graph operations, validation, and renderer as the CLI.

For AI visual review, return a project-local image path and a structured description of the rendered graph. Keep these as separate outputs so the normal screenshot stays visually clean; offer a debug overlay as an explicit option when node identification on the image is useful.

## Data ownership and storage

| Data | Source of truth / location |
|---|---|
| CLI, shared runtime, and renderer | Standalone `THREEJS_SCENE_BUILDER/cli/` |
| Tauri desktop GUI | Standalone `THREEJS_SCENE_BUILDER/gui/`, implemented after the CLI workflow is established |
| Reusable Three.js node definitions | Standalone `THREEJS_SCENE_BUILDER/library/nodes/` |
| Reusable Three.js elements and animations | Standalone `THREEJS_SCENE_BUILDER/library/elements/` and `library/animations/`; migrate compatible entries from VPS without keeping duplicate sources |
| Existing non-Three.js visual elements and motion recipes | VPS `libraries/visual_elements_library/` and `libraries/visual_animations_library/`; these remain owned by VPS |
| A scene's node instances, property values, connections, and timeline tracks | The owning video project's visual implementation folder, in a versioned graph file |
| Build receipts, preview images, frame sequences, and video renders | The owning project/build output area; these outputs can be rebuilt from the graph and pinned node/runtime versions |
| GUI preferences unrelated to a scene | Local application settings, if needed; never the source of truth for scene content |

Do not store project-specific graphs, renders, assets, private paths, or user settings in the public node library. Store asset references as project-relative paths or stable library IDs with explicit version/compatibility information.

## Requirements

- Provide a machine-readable, versioned graph format that represents node instances, property values, typed connections, asset references, render settings, and timeline data.
- Provide a documented CLI/API to list, search, and inspect nodes; create/read/update/delete graph nodes and connections; set properties; validate; build; and request a preview or frame render.
- Make the CLI sufficient to author, validate, preview, and render a scene without a separate scene-specific JavaScript or HTML file. Use one shared runtime and, if required, one generic internal browser host for Three.js rendering.
- Return machine-readable results for catalog queries, graph changes, validation, and renders, including the updated graph path, build status, diagnostics, and preview image path where applicable. Keep human-readable errors available for direct terminal use.
- Provide a searchable node catalog and node documentation suitable for both humans and AI agents. Each definition must describe its purpose, ports, properties, defaults, units, constraints, dependencies, version, examples, and known limitations.
- Validate node IDs and versions, property types and bounds, required inputs, connection compatibility, missing assets, unsupported adapters, and graph constraints before building. Report actionable errors with graph/node/property context.
- Pin or explicitly record the Three.js runtime, node definition versions, and build settings used for a scene. Make randomness seeded and frame evaluation time-based so repeat builds and requested frames are reproducible.
- Preserve a clear build receipt or inspectable runtime report so a person can review what was built. The editable graph remains the sole scene-specific source of truth; do not require users to edit generated scene code.
- Supply a Tauri desktop GUI after the CLI workflow is established. It uses the shared CLI/API for node discovery, graph inspection, property editing, preview, and timeline viewing. Keep rendering and scene logic in the Three.js toolchain; do not duplicate it in the GUI.
- Represent animation as explicit, inspectable tracks that target node instance properties and use frame or second timing, documented interpolation/easing, and deterministic absolute-time evaluation.
- Treat reusable elements as compound subgraphs and animations as time-driven subgraphs or track bundles with declared target-property interfaces. Integrate existing library entries by stable ID; use explicit adapters for legacy code-backed entries and compatibility checks for tool-specific implementations. Do not claim Blender-only or otherwise incompatible recipes work in Three.js automatically.
- Start the first integration example from `ELM-noise-grain`, whose current Three.js builder provides a concrete parameterized element and deterministic still. Move it into the standalone Three.js library as the canonical entry and update VPS references; do not retain duplicate implementation sources.
- Document setup, commands, graph format, node authoring, property editing, validation errors, build/preview, timeline semantics, and troubleshooting.

## Boundaries

- This task creates a focused Three.js authoring tool, not a general-purpose visual programming environment or general 3D modeling application.
- It does not replace Blender as the visual modeling and human-editing tool or convert every visual element and animation recipe to Three.js.
- It does not reorganize the general VPS visual libraries. Migrate only entries selected for the standalone Three.js library, preserving VPS ownership of entries for other tools.
- It does not add VPS workbench integration, automatic renderer selection, or project-wide media/data management in the initial implementation.
- It does not make speed claims until a representative scene workflow is measured, including initial node/tool setup and user revision time.
- The planned desktop interface is Tauri. Implement it after the CLI authoring and rendering workflow is usable. Keep the GUI focused on human interaction and connect it to the existing graph API rather than creating a parallel scene system.
- Do not add a node merely to make a demo graph look complete. Each node needs a clear contract, validation behavior, and a reusable use case.

## Implementation phases

1. **Graph and runtime contract:** define the versioned graph format, stable definition IDs and versions, scene-local instance IDs, typed ports, property schemas, and the CLI's structured input/output contract. Decide how the runtime resolves definitions and whether it interprets graphs directly or uses tool-managed transient compilation. Prove a small graph can be interpreted, edited, validated, and rendered as a deterministic still without scene-specific JavaScript or HTML.
2. **Shared Three.js runtime and node registry:** implement the graph loader, node registry, validation primitives, renderer host, and reusable node implementation interface. Keep node behavior implemented once in shared code; keep node properties and graph composition declarative. Define how the runtime reports implementation and dependency versions.
3. **Reusable library and first element:** establish `NODE` manifests, stable IDs/version conventions, ports and property schemas, catalog search, and node-authoring documentation. Define element subgraphs and animation target interfaces. Migrate `ELM-noise-grain` as the first canonical Three.js library entry and update VPS references so there is no duplicate implementation source.
4. **CLI authoring operations:** implement catalog list/search/inspect, graph creation and reading, node and connection CRUD, property edits, validation, and structured machine-readable results. Provide clear terminal errors with graph/node/property context.
5. **Rendering and time model:** implement build, PNG preview/still, selected-frame, and timed rendering commands through the shared runtime. Define deterministic absolute-time animation evaluation, interpolation/easing, seeded randomness, and build receipts. Prove repeatable still and selected-frame renders using `ELM-noise-grain` before adding broad animation coverage.
6. **CLI workflow completion:** document setup and commands, package the CLI for the target development environment, and demonstrate the full AI loop: search, inspect, edit the project-owned graph, validate, render, inspect the image, revise, and render again. The CLI contract and renderer must be usable before GUI implementation starts.
7. **Tauri desktop GUI:** create a focused desktop client in `gui/` after phase 6. Use the established CLI/API for library browsing, graph inspection, supported property editing, preview, and timeline interaction. Do not add a separate graph format, validator, catalog, renderer, or scene source. Decide whether the GUI invokes the CLI or connects to a local service before implementation.
8. **Workflow evaluation and documentation:** use a representative VPS visual, measure first build and one property-driven revision, check that a human can make the intended edit in the GUI, record limitations, and update relevant library/tool guides.

## Acceptance checks

- A human or AI can search and inspect the node catalog without opening every node package manually.
- A user can create a graph, add reusable nodes, edit named properties, connect compatible ports, validate the result, preview it, and render a still or timed output using documented CLI/API operations, without authoring a separate scene-specific script or HTML page.
- An AI can search and inspect nodes, edit a project-owned graph through CLI operations, request a PNG at a chosen time, receive its path plus a machine-readable graph/build summary, inspect the image, revise the same graph, and render again without a persistent localhost service.
- Invalid properties, links, assets, versions, and unsupported library references produce actionable diagnostics before rendering.
- The JSON graph is the only scene-specific editable source of truth; the CLI and GUI use the same graph format, schemas, validation, and build behavior. Any generic HTML host or internal compiled runtime artifact belongs to the tool and is not created as per-scene authoring work.
- The migrated `ELM-noise-grain` example can be instantiated by reference, its documented parameters can be edited, and a repeated still build with the same settings produces a consistent result. VPS has a maintained reference to the canonical entry and no duplicate source remains.
- A saved element can be reused as a compound graph without exposing or rewiring its internals, and a saved animation graph can attach only to compatible exposed element properties/ports.
- After the CLI workflow is established, the Tauri GUI can browse/search nodes, display and edit supported properties, show a scene preview, and present timeline tracks tied to node properties through the same graph API.
- A requested frame can be evaluated by absolute time and reproduced regardless of preview playback order; randomness is seeded or otherwise controlled.
- The grain example can use seeded position changes and flicker settings that look random while producing the same requested frame when rendered again with the same graph, seed, and time.
- Node definitions and graph files carry enough version information to identify the implementation used for a build.
- Documentation distinguishes node authoring graphs from Three.js runtime scene graphs and explains what existing ELM/ANM library entries can be used directly.
- No project media, generated renders, local settings, machine-specific paths, or unrelated files are committed.

## Original design questions

- Can the shared runtime interpret the graph directly, or does it need transient internal compilation? Any compiled output should be tool-managed; the scene graph remains the only editable scene source.
- How should code-backed legacy elements expose a compound graph interface while implementations are gradually represented as atomic nodes?
- Which animation data belongs in reusable `ANM-...` graph/track definitions, and how should tool-neutral recipes declare that their current implementation is Blender-specific?
- What API boundary should the Tauri GUI use after the CLI is complete: structured CLI subprocess calls, a local service, or a shared library with a thin JSON protocol?
- How should the Tauri webview display the Three.js preview while preserving deterministic rendering and sharing the CLI's graph state?
- What is the minimum useful node set after the `ELM-noise-grain` integration proof, based on one representative scene brief?

## Status

Planning only. No `threejs-cli` tool, node library, graph schema, renderer, or GUI has been implemented. The current model is atomic nodes → reusable element subgraphs → reusable animation graphs/tracks applied through declared target interfaces → project scene graphs. AI and human scene authors use CLI operations to create and edit graph JSON; shared runtime code supplies the reusable node behavior. Execute the CLI/runtime and deterministic render phases first, then build the Tauri GUI as a client of that established workflow.

## Related documents

- [VPS Three.js guide](https://github.com/letterp2025/video-production-system/blob/main/guides/THREEJS_GUIDE.md)
- [VPS noise grain reference](https://github.com/letterp2025/video-production-system/blob/main/libraries/visual_elements_library/ELM-noise-grain/NOTES.md)
- [Current VPS noise grain style contract](https://github.com/letterp2025/video-production-system/blob/main/libraries/visual_elements_library/ELM-noise-grain/styles/white-on-black-STY-01/STYLE.md)
- [Current VPS visual animations library](https://github.com/letterp2025/video-production-system/blob/main/libraries/visual_animations_library/README.md)
- [Current VPS visual animation recipe template](https://github.com/letterp2025/video-production-system/blob/main/libraries/visual_animations_library/ANIMATION_TEMPLATE.md)
