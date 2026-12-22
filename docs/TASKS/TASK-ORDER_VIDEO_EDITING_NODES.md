# Add a first video editing workflow to the node runtime

- **ID** THREEJS-VIDEO-001
- **Status** Planned
- **Created** 2026-12-22
- **Priority** First video workflow. Establish a reusable media and time model before adding broad video or audio catalogs.

## Objective

Let a project use local video footage as an editable source, place trimmed clips on a timeline, combine decoded frames with existing visual nodes, preview and seek them in the desktop editor, and render a playable video through the CLI.

Keep project references backend-neutral. A project node instance points to a versioned library definition. The definition maps to shared behavior through an implementation key. Three.js remains the visual renderer for generated graphics and composited frames. Video decoding, media timing and file encoding can use other shared runtime components selected by a feasibility phase.

The first implementation should prove a small video editing workflow end to end. It should also establish contracts that future audio nodes can reuse without adding audio editing to this task.

## First workflow

1. Add or select a local video source from the project library.
2. Read source metadata and choose an in point and out point.
3. Place one or more clips on a video track and set their project start positions.
4. Use hard cuts and the existing `NODE-transition` between clips. Add titles or other image layers using existing graph nodes.
5. Scrub and play in the desktop editor. Request exact frames, frame sequences and a playable video output from the CLI.
6. Save, reopen and render the same graph without creating per-scene code.

For the first slice, support one primary video track, unit playback speed and a small, explicitly tested set of source formats/codecs. Keep the track model extensible for later multitrack editing.

## Workflow and data ownership

- Keep media references, node instances, clip timing, track arrangement and project output settings in the owning project's graph JSON or its versioned project data.
- Keep the source video and any generated previews or renders with that owning project. Resolve asset paths using the existing project-relative asset rules and report missing or unsupported files before rendering.
- Keep reusable node definitions and runtime implementations in this repository. A `NODE-video-source` definition may map to shared media code, while the project graph stores its stable `ref`, version, properties and connections.
- Keep the `ref` separate from renderer or backend implementation details. A node definition can route to the visual renderer, video media handling or a future audio processor.
- Keep CLI and desktop semantics aligned. They may host the runtime differently, but a project frame must map to the same source time and visual result.
- Use synthetic or openly generated fixtures for tests. Keep user media and project-specific graphs out of the shared library.

## Requirements

### Media and runtime

- Support a video source node with a typed output that can provide the correct source frame at a requested project time. Finalize whether its public output is a stream, frame, or time-sampled layer during Phase 1.
- Inspect and validate source duration, dimensions, timestamps or frame rate, rotation/orientation metadata, and audio presence. Audio tracks are outside this task, but source audio must be reported so it is not silently misrepresented as part of the rendered video.
- Select a shared decoding and export path that works for both the CLI's browser-based runtime and the Tauri editor. The runtime may use a media backend alongside Three.js.
- Test codec and container support on the actual supported CLI browser and desktop WebView. Do not assume that browser support is identical across them.
- Preflight unavailable decoders, unsupported formats, invalid timing, unreadable assets and export failures. Give errors that identify the source node or project asset.
- Define ownership and disposal for decoded frames, textures, decoder queues, caches and temporary output. Avoid retaining video frames across graph revisions after they become unreachable.

### Time and project model

- Define how project frames map to source timestamps, including seeks made out of order and repeated requests for the same frame.
- Define clip placement, source in/out points, duration, cut behavior and the project frame rate. Document the policy for fractional frame conversions and variable-frame-rate sources in the machine-readable schema and runtime diagnostics.
- Define how a timed transition samples outgoing and incoming footage around an edit point, including any required source handles. Reject a transition when its source ranges cannot supply the requested frames.
- Extend the graph format without breaking existing schema-1 projects. The current top-level `timeline` stores animation clips, so add a versioned and unambiguous way to represent video tracks and clips, or introduce a migration with backward-compatible loading.
- Keep animation clips and video edit clips distinct in validation and authoring. Preserve existing absolute-frame animation sampling.
- Reuse the existing transition node with frame-sampled clip outputs where its layer contract fits. Keep the existing effect inputs, animation ownership and transition timing behavior intact.

### Editing and output

- Provide a clear Library and Inspector workflow for adding a video source, choosing clip ranges and connecting sampled frames to existing image operations.
- Show video clip intervals and track placement in the timeline. Support exact frame fields and basic move/trim operations with the same validation as CLI changes.
- Keep preview seeking frame-addressable. Playback may skip display frames under load, while seeking and export still request the exact project frame.
- Let the CLI render an inclusive frame range and encode one playable output container with a supported video codec. Report selected codec, dimensions, frame rate and output duration.
- Make output reproducible for a fixed project, source media, runtime versions and render settings. Record enough runtime and source information in the render receipt to diagnose mismatches.

## Implementation phases

### 1. Prove the media path and settle contracts

Create a small test graph and synthetic video fixture. Compare candidate source and export approaches for the CLI and desktop WebView. Options may include browser media elements and `VideoTexture`, WebCodecs with required container handling, or a native shared media backend. Measure exact seeking, reverse/random access, export, codec coverage, resource cleanup and frame parity.

Choose a first supported input/output set based on those checks. Define source-frame semantics, clip data, graph schema migration and port types before implementing a large node catalog. Record the backend behind definition-level implementation keys.

### 2. Add project and library support

Add versioned node definitions and CLI graph operations for video source and clip placement. Add asset checks, metadata inspection, typed connection validation and backward-compatible project loading. Keep runtime backend identifiers out of project node instances.

### 3. Decode and sample video frames

Load sources, request the exact frame for a project sample time, convert the decoded frame into a visual layer for existing transform/composite/transition nodes, and release resources when appropriate. Verify deterministic behavior under sequential playback, reverse seeks and repeated frame requests.

### 4. Add the first timeline editing controls

Represent a single primary video track with ordered clips, source in/out points and project placement. Add Inspector frame controls and timeline move/trim handles. Support hard cuts and demonstrate the existing timed transition with a title or foreground layer remaining visible.

### 5. Add CLI and desktop render/export parity

Render selected frames and a frame range through the CLI, then encode the supported playable output. Integrate editor preview, seeking, save/reopen and export. Compare frame content and timing between CLI and desktop at the project's supported aspect ratios and frame rates.

## Boundaries

- Keep this task focused on video. Audio mixing, audio effects, waveform editing and audio export need a follow-up task based on the shared project-time model.
- Defer multitrack video, nested sequences, multicamera editing, speed ramps, optical flow, stabilization, proxy generation, advanced color management and broad codec coverage.
- Do not replace the current graph source with custom JavaScript, HTML or backend-specific node instances.
- Do not store project media, renders or private sample graphs in the shared library.
- Do not require Three.js to decode, schedule or encode every kind of media. Keep visual rendering and media handling behind the shared project runtime contracts.
- Keep this pass code-focused. Defer long user guides, walkthroughs and capability prose until the project model and controls stabilize. Node manifests, schema, CLI help, diagnostics and regression tests remain implementation requirements.

## Acceptance checks

- [ ] Existing schema-1 graphs load, preview and render with unchanged node and animation behavior.
- [ ] A project can reference a valid local video asset and reports missing, unreadable and unsupported sources before export.
- [ ] A tested source clip can be trimmed and placed on the first video track. Metadata, source range, project interval and frame mapping are visible in the graph or inspect output.
- [ ] At specified project frames, cuts and transition endpoints select the expected source frames. Midpoints use the expected layers. Reverse seeks and repeated requests produce the same results.
- [ ] Transition start, middle and end frames follow the documented source-handle policy without gaps or unintended repeated frames.
- [ ] The existing `NODE-transition` can consume sampled video frames with its duration and alignment preserved. A title or other independent foreground layer remains visible across the edit.
- [ ] The desktop editor can add, inspect, move and trim a clip, scrub to exact frames, save and reopen the project.
- [ ] The CLI can render selected frames and encode a playable output with declared dimensions, frame rate and duration. Output timing and frames match the desktop runtime within the defined backend tolerance.
- [ ] Invalid ranges, incompatible ports, unsupported codec/container combinations, decode errors and encode errors fail with actionable node or file context.
- [ ] Decoded frame and texture resources are released after graph changes or project close. Existing renderer caches remain correct.
- [ ] Graph JSON stays the only project-editable source. No scene-specific code is required.

## Related documents

- [Node-based media builder future study](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md)
- [2D transform animation](TASK-ORDER_2D_TRANSFORM_ANIMATION.md)
- [Transition effects](TASK-ORDER_TRANSITION_EFFECTS.md)
- [Typography effects](TASK-ORDER_TYPOGRAPHY_EFFECTS.md)
- [Three.js CLI node authoring](TASK-ORDER_THREEJS_CLI.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
