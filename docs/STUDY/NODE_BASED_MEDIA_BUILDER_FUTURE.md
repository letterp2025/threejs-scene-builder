# A Node-Based Media Builder with a CLI

**Study started:** 2026-12-22

**Last updated:** 2026-12-24

**Status:** Exploratory. This records a product direction and questions for later design work.

## Purpose

This study records how Three.js fits into the current application and begins widening the product question. The project may grow from a procedural scene builder into a node-based video and animation editor with a command-line interface. Video, audio, still images, graphics, animation and 3D scenes could become parts of one authoring workflow.

The goal of the study is to explore how those capabilities could fit the existing graph, timeline, renderer and project-file approach. It should help us expand the system in coherent pieces while keeping projects editable, reusable and automatable.

## Working direction

The application is best understood as a **node-based media creation and editing system with a CLI**. Three.js is an important visual rendering engine within a product that also includes the graph model, timeline, command-line workflows and future media operations.

The node library can grow to cover many media operations. A useful editor will also need first-class ways to arrange those operations over time, organize tracks, handle source media, keep audio and video synchronized, and render or export results. The node graph and timeline can work together as two views of the same project.

This expands the earlier procedural-visual focus recorded in [Three.js, Fusion, and Our Procedural Node System](THREEJS_AND_FUSION_PROCEDURAL_NODES.md). That study is a useful account of the narrower starting point. This document opens a broader product exploration.

## How Three.js fits today

Three.js is a JavaScript graphics library. It turns shapes, images and drawing instructions into pixels, usually with help from the graphics hardware.

| Three.js concept | Meaning | Use in this project |
|---|---|---|
| Renderer | Produces pixels from drawing instructions | `THREE.WebGLRenderer` draws each requested frame |
| Geometry | The points and surfaces that make a shape | Used by 3D objects and full-frame effect planes |
| Material | Describes how a surface should appear | Standard materials shade objects; shader materials run custom effects |
| Texture | An image that can be sampled or placed on a surface | Images, text canvases and intermediate layers |
| Render target | An off-screen image created during rendering | Stores a node's layer so another node can use it |
| Three.js `Scene` | A container of renderable objects, lights and related data | Created by the renderer while drawing an operation |

Our **scene graph** is the project's JSON recipe. A Three.js **`Scene`** is a graphics object created during rendering. They are different things that share a name.

The editor's node diagram is drawn with HTML and SVG in [`gui/src/graph.js`](../../gui/src/graph.js). It presents the project recipe. Three.js draws the scene preview.

## Project references and implementations are separate

The `ref` in a project graph is backend-neutral. It names a reusable library definition by its public node ID. The project instance stores that ID, its version and the chosen property values. It carries no JavaScript module path or Three.js class name:

```json
{
  "id": "shotChange",
  "ref": "NODE-transition",
  "version": "1.0.0",
  "props": {
    "effect": "cross-dissolve",
    "progress": 0,
    "direction": "right",
    "feather": 0,
    "color": "#000000",
    "matte": "#000000"
  }
}
```

The shared definition in [`library/nodes/NODE-transition/node.json`](../../library/nodes/NODE-transition/node.json) describes its ports and property schema. It also contains `"implementation": "transition"`. The graph builder looks up that definition, validates the instance, and adds the implementation key to a temporary runtime operation. Shared rendering code dispatches the operation to the transition implementation.

That key is a route to shared behavior. The visual transition currently uses Three.js. A future video source or audio gain node could route to a media decoder or audio processor while keeping the same kind of project reference. The project graph therefore refers to a library capability. The runtime decides which shared subsystem executes it.

In the current system, each executable `NODE` definition has an implementation key. The saved project instance does not repeat it. `ANM` entries describe tracks sampled by the shared motion evaluator, and `ELM` entries expand into their constituent nodes. Their behavior comes from those shared systems and child node definitions.

For naming, **project runtime** can mean the whole system that reads and executes a graph. **Three.js renderer** can mean the visual backend specifically. **Implementation key** names the shared handler selected by a node definition. Keeping those terms separate will help as media and audio processing join the visual path.

## How a frame travels through the current system

1. A project graph stores settings, nodes, links, animation clips and the selected output as data.
2. [`cli/graph.js`](../../cli/graph.js) validates the graph, follows connections, and resolves library entries into runtime operations with implementation keys.
3. [`cli/browser/motion.js`](../../cli/browser/motion.js) samples the animation values for the requested frame.
4. [`cli/browser/render.js`](../../cli/browser/render.js) maps operations to shared rendering implementations and creates their layers.
5. Three.js renders the connected operations into textures and combines them into the final image.
6. The editor shows the renderer's canvas. The CLI can capture a PNG or render a numbered frame sequence.

The desktop editor reuses the browser renderer. [`gui/build.mjs`](../../gui/build.mjs) copies the shared modules from `cli/browser/` into the editor runtime when it builds. This keeps one implementation of each effect while letting the CLI and desktop editor use it.

### A transition example

Two image layers can connect to the `from` and `to` inputs on `NODE-transition`. Its output can feed a composite's background, with a title layer on top. `ANM-transition` samples a progress value for each frame. The shader in [`cli/browser/transition.js`](../../cli/browser/transition.js) samples the two image textures and computes the pixels for a dissolve, wipe, push, slide-over or dip-to-color effect.

Text follows a similar layer path. The text implementation draws into a canvas, makes a texture from that canvas, then passes it through the shared rendering and compositing code.

This is the core relationship. JSON describes what the scene needs. Shared code interprets that data and uses Three.js to render the visual result. Projects do not need custom JavaScript for each scene.

## A wider media model

The current renderer mostly treats node outputs as image layers. Expanding into video and audio raises a need for clear types and time rules. A future port vocabulary could include ideas like these.

| Media or value | Examples of operations | Questions to resolve |
|---|---|---|
| Image layer | Still image, text, mask, composite, transition | How are color space, transparency, image dimensions and pixel formats described? |
| Video source | Decode footage, select a source range, change speed | How are source timestamps mapped to project time and frames? |
| Audio stream | Decode sound, trim, fade, gain, pan, mix | What sample rate and channel layout are used? How are audio edits kept sample-accurate? |
| Animation or control signal | Keyframes, easing, procedural motion, audio-reactive values | How can a node drive a property over time without conflicting writers? |
| 3D scene or object | Geometry, camera, materials, lights, rendered output | Where does a 3D scene become a 2D image layer for later compositing? |
| Timeline clip or sequence | Ordered video and audio ranges, transitions, nested scenes | Which parts belong to a timeline and which parts belong in a processing graph? |

These are research concepts rather than proposed type names. Typed inputs and outputs can help the editor catch incompatible connections and help the CLI give precise validation errors.

## Nodes and timeline have different jobs

Nodes describe operations and connections. The timeline describes when media appears and how long it runs. For example, a video clip may be trimmed to a source range, placed on a track, passed through color and transform nodes, and overlapped with another clip through a transition. An audio clip may share the same project interval while using its own source sample positions.

This suggests a project model with connected parts:

```text
Project media and assets
          ↓
Timeline clips and tracks ── project time, trims, transitions, sync
          ↓
Processing graphs ────────── image, video, audio and 3D operations
          ↓
Renderer and export ───────── preview, stills, video and audio outputs
```

The exact data model remains open. Timeline clips could reference reusable node graphs, or graph nodes could carry more of the timeline structure. The next design work should compare those shapes using real editing examples. Either way, tracks, clip boundaries, source ranges and sync need clear representation in project data and CLI commands.

## What broader video and audio support would involve

### Video editing

Video support would require project-owned media references, source in and out points, frame-rate conversion rules, clip ordering, speed changes, transitions and decoding. The renderer would need to request the correct source frame for each project frame and make seeking predictable. Proxies or caching may become important for smooth preview.

The existing image, text, transform, composite and transition nodes provide a visual-effects foundation. A footage-editing workflow would connect those effects to source clips through the timeline and media-source model.

### Audio editing

Audio support would bring track arrangement, trimming, gain, fades, panning, mixing, waveforms, channel layouts and audio effects. It would also add sample-based timing alongside the project's video frames. The project needs explicit clock and synchronization rules so a seek or export gives stable results.

Three.js can remain the visual renderer. Audio editing would need an audio processing path and editor controls suited to continuous sound. The graph could connect audio operations just as it connects image operations, while the shared project model defines how those operations are timed and rendered.

### Animation

Animation already has a timeline and reusable animation entries. As the app grows, animation may apply to node properties, clips, transitions, audio parameters or values derived from another node. A shared time model and a clear rule for property ownership will be important before the animation system becomes more general.

## CLI as a core part of the product

The CLI can make the system useful for repeatable production and automation. It should eventually be able to create, inspect, validate, modify and render the same project model the editor uses. A graph or timeline edit made in the CLI should appear in the app, and an app save should remain understandable to CLI workflows.

As the project expands, the CLI could support batch rendering, repeatable media preparation, preset application, validation, frame or audio-range rendering, and scripted project assembly. These are possible capabilities for later study. Their common foundation is a versioned project format, a shared validation model and reusable rendering code.

### Frame rendering and video encoding are different steps

For an export, **rendering a frame** means producing the image for one project frame. The runtime evaluates the graph for that frame, resolves its source pictures, and asks Three.js/WebGL to draw the result. This repeats for every requested output frame.

The browser captures each frame as a PNG and returns it to Node. The CLI pipes the PNG to FFmpeg, which encodes the pictures as H.264 and muxes them into an MP4 while the next frames are being produced. This overlap means the pipe timing alone cannot tell us the cost of encoding.

| Step | What it measures | CLI performance field |
| --- | --- | --- |
| Graph evaluation | Build the operations and values needed for the requested frame | `graphEvaluation` |
| Source decode | Resolve the source pictures used by the graph | `sourceDecode` |
| Browser round trip | Send the plan and pictures, prepare and draw the frame, capture the PNG and return it to Node | `webglRender` |
| Encoder handoff | Convert base64 to a buffer and write to FFmpeg's input pipe, including any wait for capacity | `outputWrite` |
| Encode and verify | Drain the encoder, finish muxing, verify metadata and rename the MP4 | `encodeAndVerify` |

#### Documentary sample

The five-minute reconstruction used 1280 × 720 at 30 fps (9,000 frames). We stopped after 523 frames. Media indexing took 77.3 seconds. The frame loop took 188.1 seconds at 2.78 frames per second. Graph evaluation took 22.5 seconds, source decoding 6.0 seconds, the browser round trip 159.2 seconds and encoder handoff 0.27 seconds. The estimated full export time was roughly 55 minutes plus finalization, which the sample never reached.

The browser call accounted for about 85% of the measured frame loop. The original report recorded only the total, so we cannot recover how much of those 159.2 seconds went to drawing, capture or moving data.

The original report is `documentary-first-five-minutes.mp4.performance.json` beside the documentary project's render output.

#### Incoming picture transport experiment

A controlled export comparison then measured the first 300 frames of that documentary. The baseline used base64 picture payloads. The candidate sent raw RGBA pictures over a short-lived localhost endpoint. Both produced 300 frames at 1280 × 720, 30 fps, H.264.

| Run | Frame loop | Total export | Indexing | Average frame rate |
| --- | ---: | ---: | ---: | ---: |
| Base64 baseline | 106.573 s | 183.457 s | 75.575 s | 2.815 fps |
| Localhost RGBA | 41.354 s | 114.556 s | 72.002 s | 7.254 fps |

The first candidate reduced frame-loop time by 61.2% and total export time by 37.6%. A second pair reversed the run order. Its candidate took 43.158 seconds for the frame loop (6.951 fps), compared with 121.147 seconds (2.476 fps) for base64: a 64.4% reduction. Total time was 140.799 seconds versus 189.905 seconds, a 25.9% reduction. All 300 decoded frame hashes matched, and FFprobe reported the same H.264 settings, dimensions, frame rate, duration and frame count. Across both candidate runs, frame-loop time was 41.354–43.158 seconds; media indexing varied from 72.002 to 96.288 seconds. Three paired synthetic fixture rounds showed similar throughput when no video source was present and clear gains with one or two simultaneous video sources. The focused test suite passed 22 tests.

The repeat confirms that incoming picture transfer was a major bottleneck. The largest remaining per-frame browser remainder is bridge and serialization overhead. Graph evaluation, source decoding, PNG writing and finalization are smaller in this sample. The export task order tracks the complete measurement and validation plan: [faster video exports](../TASKS/TASK-ORDER_EXPORT_FRAME_THROUGHPUT.md).

#### Media indexing experiment

The documentary uses 68 unique H.264 MP4 assets containing 11,281 frames (489,276,065 bytes). The existing sequential index pass spent 71.231 seconds in frame-level FFprobe scans. A packet-only scan took 5.813 seconds and matched counts, presentation timestamps and durations for all 68 assets. It was not adopted because packet data cannot preserve the current per-frame dimension check.

A bounded four-worker diagnostic ran the same frame-level scans in 16.556 seconds and returned the same 11,281 frames. The CLI now uses asynchronous FFprobe scans with a four-process limit. A matched export pair under this implementation measured:

| Run | Frame loop | Total export | Media indexing | Average frame rate |
| --- | ---: | ---: | ---: | ---: |
| Base64 | 124.721 s | 141.709 s | 15.575 s | 2.405 fps |
| Localhost RGBA | 48.544 s | 68.884 s | 18.907 s | 6.180 fps |

That pair reduced frame-loop time by 61.1% and total time by 51.4%. All 300 decoded frame hashes matched, and both MP4s had the same verified settings. The source indexer change preserved VFR, PTS, and dimensions in the passing video tests.

In the RGBA candidate, media indexing took 18.907 s before the frame loop. The 48.544 s frame loop included 11.246 s graph evaluation, 3.498 s source decoding and a 33.611 s browser/WebGL call. Within that browser call, graph drawing took 1.498 s, PNG capture took 9.661 s and the remaining 22.391 s included a 10.368 s fetch wait plus bridge and serialization work. Output writing took 0.175 s and finalization took 0.295 s; the complete export took 68.884 s. These instrumented phase values use their own timing boundaries and do not add up exactly to wall time.

#### Cached frame-plan experiment

Sampling the shared playback plan took a median 0.075 seconds for 300 frames, compared with 10.035 seconds for rebuilding each frame. A browser-held static plan prototype reduced the Node graph-evaluation phase, but its export frame loop was 43.134 seconds, essentially the same as a prior 43.158-second run without that prototype. Browser time grew, so the prototype was removed. The experiment did not demonstrate an end-to-end gain.

The full 9,000-frame export was deferred at the user's request. It remains the final acceptance step; the short export measurements do not establish the full-run wall time or behavior.

#### Measuring the browser call

The [CLI timing breakdown](../../cli/README.md#reading-export-timings) divides `phaseMilliseconds.webglRender` into four cumulative durations under `webglRenderBreakdownMilliseconds`. A separate synthetic check used one 1280 × 720 H.264 test pattern source, 30 frames at 3 fps. The browser call took 5,547.05 ms across those frames.

| Field | What happened | Total (ms) |
| --- | --- | ---: |
| `renderPreparation` | Set up the camera and frame, create reachable layers, convert pictures and mark textures for upload | 104.30 |
| `graphDraw` | Traverse the graph and issue Three.js draw calls, including lazy setup | 125.00 |
| `pngCapture` | Capture the canvas as PNG and extract the base64 payload | 509.80 |
| `browserBridgeAndSerialization` | Remaining time including plan and picture transfer, dispatch, PNG serialization and return, and other unmeasured overhead | 4,807.95 |

The residual accounted for about 87% of the synthetic browser call. It cannot isolate transfer time or distinguish the cost of sending pictures from returning the PNG. WebGL also queues work asynchronously. The draw timer observes CPU wall time, and capture may include waiting for GPU work. A new documentary sample would be needed to see which part dominates that graph.

## Design questions to study next

1. What does “video editing” need to mean for the first useful end-to-end workflow? Does it start with basic source clips, trims, tracks, transitions and overlays?
2. What is the common project clock, and how does it map to video frames and audio samples at different rates?
3. Which values are layer images, streams, timeline clips, animation signals or ordinary properties? How do ports express those types?
4. How should projects reference, package and validate local media, fonts and other assets?
5. Which audio engine and video decoding path can serve both the desktop editor and CLI reliably?
6. How should the UI divide work among the node graph, timeline, preview, media browser and inspector?
7. What caching and proxy strategy can make a graph with footage, effects and audio responsive?
8. Which export formats, codecs and quality controls are in scope for an initial broader editing workflow?

Specific engine or codec choices should follow a focused feasibility study. This document does not make those choices.

## Suggested way to make the vision concrete

Describe a small, complete editing scenario before choosing a broad catalog of new nodes. One candidate is a short piece containing two trimmed video shots, a title built from current text nodes, a timed transition, a music bed, and audio fades. The same project would be edited in the app and CLI, saved, reopened, sought to exact points, and exported with audio and video aligned.

That example would expose the foundational needs: media references, timelines and tracks, typed graph connections, frame and sample time, preview seeking, caching, rendering, and export. Once those rules are clear, each new node family can build on them.

The objective is to discover how far the current node graph, shared runtime and CLI can grow into a flexible creative editor, and which specialized media workflows fit the product well.

## Relationship to other studies

- [Three.js, Fusion, and Our Procedural Node System](THREEJS_AND_FUSION_PROCEDURAL_NODES.md) explains the original visual-rendering scope.
- [Fusion Node Catalog and Focus](FUSION_NODE_CATALOG_AND_FOCUS.md) inventories a reference compositing system and groups capabilities for study.
- [Node capabilities](../NODE_CAPABILITIES.md) records implemented node behavior and links it to shared code.
