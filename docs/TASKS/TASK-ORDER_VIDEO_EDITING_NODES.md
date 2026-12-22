# Add a first video editing workflow to the node runtime

- **ID** THREEJS-VIDEO-001
- **Status** Completed 2026-12-22 for the first Windows checkout workflow with external FFmpeg and FFprobe.
- **Created** 2026-12-22
- **Priority** First video workflow. Establish a reusable media and time model before adding broad video or audio catalogs.

## Objective

Let project graphs use local video footage as timed frame sources, combine decoded frames with existing visual nodes, scrub the whole project with one universal playhead, and render a playable video through the CLI. Build the media path from replaceable stage adapters so the project format and node definitions do not become tied to FFmpeg, Three.js, a browser API or another media implementation.

Keep project references backend-neutral. A project node instance points to a versioned library definition. The definition maps to shared behavior through an implementation key. Three.js remains the visual renderer for generated graphics and composited frames. Video demuxing, decoding, media timing, frame transfer, encoding and container muxing use shared runtime components behind stable contracts. A feasibility phase selects the first adapters; FFmpeg is the suggested first candidate, not a permanent project dependency.

Each video node instance defines its own source range and when it contributes frames. The global playhead asks the graph for one project frame, and the runtime evaluates all nodes at that time. This pass adds a simple universal scrubber and API support. It does not add per-layer clip lanes or a track-based timeline editor.

The first implementation should prove a small video workflow end to end. It should also establish contracts that future audio nodes can reuse without adding audio editing to this task. Each stage must be replaceable independently: for example, a decoder and an encoder may come from different backends.

## First workflow

1. Add a `NODE-video-source` instance that points to a local video and defines its project start, source in point and visible duration.
2. Connect its frame-layer output to existing transform, composite or transition nodes.
3. Add another video source with an overlapping project interval when a transition needs two moving inputs. Attach the existing `ANM-transition` to the `NODE-transition` instance to define transition progress.
4. Scrub or play the single project playhead in the desktop editor. The preview shows the graph evaluated at that project frame.
5. Request an exact frame, frame range or playable video output through the CLI.
6. Save, reopen and render the same graph without creating per-scene code.

For the first slice, support node-owned timing at unit playback speed and a small, explicitly tested set of source formats/codecs. Multiple video source nodes may overlap in project time so a transition can sample both. A single universal playhead seeks and plays the entire graph.

## Workflow and data ownership

- Keep media references, node instances, node timing and project output settings in the owning project's graph JSON or its versioned project data.
- Keep the source video and any generated previews or renders with that owning project. Resolve asset paths using the existing project-relative asset rules and report missing or unsupported files before rendering.
- Keep reusable node definitions and runtime implementations in this repository. A `NODE-video-source` definition may map to shared media code, while the project graph stores its stable `ref`, version, properties and connections.
- Keep the `ref` separate from renderer or backend implementation details. A node definition can route to the visual renderer, video media handling or a future audio processor.
- Keep backend names, command-line flags, native handles and tool-specific configuration out of graph JSON and reusable node definitions. Runtime or export configuration may select an adapter and output profile; diagnostics and render receipts may record which adapter and version were used.
- Keep timing in project data and evaluate it from one absolute project frame. A video source node instance defines its own visible interval and source-time mapping through properties rather than a separate video-track clip record.
- Keep CLI and desktop semantics aligned. They may host the runtime differently, but a project frame must map to the same source time and visual result.
- Use synthetic or openly generated fixtures for tests. Keep user media and project-specific graphs out of the shared library.

## Requirements

### Media and runtime

- Define `NODE-video-source` as a time-sampled frame-layer source. At a requested project frame it emits the selected decoded picture as a `layer`, which can connect directly to existing visual nodes. The media backend decodes footage and the visual renderer consumes the frame as a texture.
- Define node-owned video timing. At minimum, specify a project start frame, source in point and visible duration. Keep unit playback speed in the first pass unless the media spike shows that a different minimum is necessary.
- Output a transparent layer when the video source is outside its active project interval. Define how downstream transitions handle inactive sources and require overlapping active intervals when both transition inputs need moving footage.
- Inspect and validate source duration, dimensions, timestamps or frame rate, rotation/orientation metadata, and audio presence. Audio tracks are outside this task, but source audio must be reported so it is not silently misrepresented as part of the rendered video.
- Select a shared decoding and export path that works for both the CLI's browser-based runtime and the Tauri editor. The runtime may use a media backend alongside Three.js.
- Test codec and container support on the actual supported CLI browser and desktop WebView. Do not assume that browser support is identical across them.
- Define replaceable, backend-neutral contracts for at least media inspection/demuxing, frame decoding, project-time frame requests, rendered-frame delivery, video encoding and container muxing. Keep scheduling and graph evaluation in the shared project runtime. Adapters may combine internal steps when a tool requires it, but the contracts must let decode, encode and mux implementations be changed independently.
- Define common frame and timing values at adapter boundaries: integer project-frame index, rational project frame rate/time base, source presentation timestamp, frame dimensions, pixel format, color metadata, row layout and frame ownership/lifetime. Do not expose an adapter's native frame or timestamp types to graph JSON or node behavior.
- Define capability reporting for available decoders, encoders, containers and optional hardware paths. Choose adapters from runtime/export configuration, provide actionable unsupported-capability errors, and make any fallback visible in diagnostics rather than silently changing export behavior.
- Keep hardware acceleration optional and measured. Benchmark end-to-end render throughput, seek latency, memory use and frame-transfer/readback costs; do not assume a hardware path is always faster or available.
- Do not implement a project-owned codec or container format. Use established external media implementations behind adapters.
- Preflight unavailable decoders, unsupported formats, invalid timing, unreadable assets and export failures. Give errors that identify the source node or project asset.
- Define ownership and disposal for decoded frames, textures, decoder queues, caches and temporary output. Avoid retaining video frames across graph revisions after they become unreachable.

### Time and project model

- Define how project frames map to source timestamps, including seeks made out of order and repeated requests for the same frame.
- Map each requested project frame to video source presentation timestamps. Document the policy for frame-rate conversion, fractional timestamps and variable-frame-rate sources in the machine-readable schema and runtime diagnostics.
- Define how overlapping video source nodes feed outgoing and incoming frames into a timed transition. Require enough source frames for the requested transition interval and reject unavailable ranges.
- Preserve schema-1 graphs. Keep the existing top-level `timeline` for animation clips. Store first-pass video timing on video node instances so the project does not need a new track collection.
- Preserve existing absolute-frame animation sampling. Reuse `ANM-transition` to drive the existing `NODE-transition` progress property and retain its saved timing and alignment behavior.

### Editing and output

- Provide a clear Library and Inspector workflow for adding a video source and editing its timing and source range as node properties.
- Provide one universal playhead with frame-accurate scrub, play, pause and current-frame feedback. Seeking the playhead samples all time-aware nodes. Keep timing configuration in node properties and CLI/API operations, without adding video track lanes, clip blocks or layer-based trim controls.
- Keep preview seeking frame-addressable. Playback may skip display frames under load, while seeking and export still request the exact project frame.
- Let the CLI render an inclusive frame range and encode one playable output container with a supported video codec. Report selected codec, dimensions, frame rate and output duration.
- Separate output intent (container, codec, dimensions, frame rate, quality and audio policy) from backend-specific options. Keep adapter selection in runtime/export configuration and record the chosen adapters, versions, capabilities and relevant settings in diagnostics or the render receipt.
- Treat encoding and muxing as distinct responsibilities in the contracts: the encoder compresses ordered frames with explicit timestamps; the muxer packages encoded packets and stream metadata into a playable file. An adapter may wrap both, but callers must not depend on a combined tool-specific API.
- Make output reproducible for a fixed project, source media, runtime versions and render settings. Record enough runtime and source information in the render receipt to diagnose mismatches.

## Implementation phases

### 1. Prove the media path and settle contracts

Create a small test graph and synthetic video fixture. Compare candidate source and export approaches for the CLI and desktop WebView. Evaluate FFmpeg as the initial candidate, GStreamer, browser media elements with `VideoTexture`, WebCodecs with separate container handling, and suitable native shared media APIs. Compare decode and encode independently; one implementation need not own the whole pipeline. Measure exact seeking, reverse/random access, end-to-end export throughput, codec/container coverage, pixel-transfer cost, hardware acceleration availability, packaging/operational fit, resource cleanup and frame parity.

Choose the first adapters and supported input/output set based on those checks. FFmpeg may be the first production adapter if it gives the best practical CLI/export baseline; keep the interfaces implementation-neutral so a faster or better-supported adapter can replace or complement it. Define source-frame semantics, node-owned timing properties, common frame/time values and port types before implementing a large node catalog. Keep schema-1 graphs valid. Record node behavior behind definition-level implementation keys, and record media adapter selection only in runtime/export configuration and diagnostics.

#### Local spike results (2026-12-22, Windows host)

- The existing CLI renders a WebGL canvas to PNG data URLs and writes a numbered PNG sequence. Tauri preview also renders through WebGL and currently exports a still PNG. Neither path has video decoding or encoding integration. FFmpeg/ffprobe are available on this host; GStreamer is not installed.
- A synthetic 640×360, 30 fps, 300-frame graph was rendered and exported two ways. Rendering PNG files then invoking FFmpeg took 9.692 seconds total (4.620 seconds render, 5.072 seconds encode). Streaming the same PNG frames from Chromium to FFmpeg with `image2pipe` took 6.746 seconds including browser setup. Both produced byte-identical, playable H.264 MP4 files with 300 frames and 10 seconds duration. The streaming path avoids the temporary PNG sequence but still transfers PNG data through the browser bridge; raw RGBA transfer remains unmeasured.
- A separate indexed CFR H.264 fixture was sought in the order frames 15, 27, 3 and 15. Chromium 159, after the seek completed, and FFmpeg both returned the expected indexed frames. This confirms a small, fully available MP4 fixture can support out-of-order frame requests; it does not settle variable-frame-rate behavior or large-file range delivery.
- FFmpeg's H.264 encoder smoke test on a synthetic 1920×1080, 150-frame source completed at about 92 fps with `libx264`, 283 fps with `h264_mf`, and 68 fps with `h264_nvenc`. `h264_amf` was unavailable because its runtime DLL was missing. These are local availability/throughput observations, not quality-matched or representative application benchmarks.
- Chrome 159 reported H.264 WebCodecs support and encoded 30 synthetic 640×360 frames into 30 chunks in about 361 ms. Those chunks still need a separate muxer to become a playable file. This makes WebCodecs a viable alternate adapter to revisit, but not the first integrated export path.
- **Provisional first backend:** use FFmpeg as the first shared media adapter for inspection, decoding, and encode/mux. Keep decoding, encoding, and muxing behind separate contracts, and stream rendered frames into FFmpeg rather than storing a PNG sequence for export. The local result supports FFmpeg as a practical baseline; it does not show that FFmpeg or any one encoder is universally fastest.
- The [Windows verification record](#implementation-and-verification-on-windows-2026-12-22) covers the Tauri WebView, executable discovery and frame transfer. GStreamer remains an unbenchmarked alternative on this host.

### 2. Add project and library support

Add versioned node definitions and CLI graph operations for video sources and node-owned timing. Add asset checks, metadata inspection, typed connection validation and backward-compatible project loading. Keep runtime backend identifiers out of project node instances.

#### Phase 2 implementation record (2026-12-22)

- Added versioned `NODE-video-source` with a project-relative video file, integer project start frame, source in point in seconds and visible duration in project frames. Its active interval is half-open: `[startFrame, startFrame + durationFrames)`. When `durationFrames` is omitted on CLI add, it fills the remaining project frames.
- Graph plans report whether the node is active at the requested frame, the rational project frame rate and a rational source time in seconds. Existing typed port checks accept its `layer` output on visual inputs and reject mismatched values. Video paths stay beneath the graph folder and use an explicit container-extension allowlist.
- Added `inspect-media SOURCE` as a separate metadata operation. The normalized result includes video stream, frame rate, time base, dimensions, orientation, color fields, duration, container and audio presence. Its FFprobe adapter can be selected with `THREEJS_FFPROBE`; this tool selection is not saved to graph JSON.
- Verified the command against the synthetic indexed MP4 used in the phase 1 spike. It reported H.264, 64 × 64, 30/1 average and nominal frame rate, 1/15360 time base, 30 frames, one second and no audio.
- Added focused tests for CLI timing edits, rational frame mapping, interval boundaries, typed links and normalized media metadata. Frame decoding, preview rendering and source-range validation against decoded duration remain in later phases.

### 3. Decode and sample video frames

Load sources through the selected demux/decode adapter, request the exact frame for a project sample time, convert the decoded frame through the common frame contract into a visual layer for existing transform/composite/transition nodes, and release resources when appropriate. Verify deterministic behavior under sequential playback, reverse seeks and repeated frame requests. Preserve an adapter seam so another decoder can be substituted without changing graph nodes.

### 4. Add node-owned timing and the universal playhead

Represent video source intervals through node properties. Make one project playhead seek and play all time-aware graph operations. Add Inspector fields and CLI/API operations for node timing and source ranges. Support hard cuts between non-overlapping intervals and demonstrate the existing `NODE-transition` plus `ANM-transition` over overlapping source intervals, with a title or foreground layer remaining visible. Retain existing animation lanes for `ANM` clips. Keep video clip and track editing controls out of this pass.

### 5. Add CLI and desktop render/export parity

Render selected frames and a frame range through the CLI, pass ordered frames and timestamps through the selected encoder and muxer adapters, then finalize the supported playable output. Integrate editor preview, seeking, save/reopen and export. Compare frame content and timing between CLI and desktop at the project's supported aspect ratios and frame rates. Compare the selected backend against the feasibility baseline, and verify the export still uses the same project graph when adapters are changed.

## Boundaries

- Keep this task focused on video. Audio mixing, audio effects, waveform editing and audio export need a follow-up task based on the shared project-time model.
- Defer multitrack video, nested sequences, multicamera editing, speed ramps, optical flow, stabilization, proxy generation, advanced color management and broad codec coverage.
- Do not replace the current graph source with custom JavaScript, HTML or backend-specific node instances.
- Do not store project media, renders or private sample graphs in the shared library.
- Do not require Three.js to decode, schedule or encode every kind of media. Keep visual rendering and media handling behind the shared project runtime contracts.
- Do not bind the project schema, node properties or transition logic to FFmpeg or any other media tool. Backend-specific command strings and native handles belong inside adapters.
- Do not require every stage to use the same backend. Keep the frame/time contracts stable so decoding, encoding and muxing can be mixed or replaced where supported.
- Keep this pass code-focused. Defer long user guides, walkthroughs and capability prose until the project model and controls stabilize. Node manifests, schema, CLI help, diagnostics and regression tests remain implementation requirements.

## Implementation and verification on Windows, 2026-12-22

The first supported profile is local SDR H.264 MP4 input and silent H.264 MP4 output with even dimensions. The checkout discovers FFmpeg and FFprobe through PATH or explicit `THREEJS_FFMPEG` and `THREEJS_FFPROBE` paths. The editor shares the installed Node runtime and tools. No binaries are bundled. Hardware acceleration is optional future work. The CLI lists build capabilities separately from the selected software configuration.

- [Shared sampling](../../cli/browser/time.js) accepts schema-1 numeric rates and exact fractions such as `30000/1001`. Frame zero of the source is its first video presentation timestamp. At unit speed the sampler chooses the latest picture starting at or before the requested rational time. An exact end time is outside the source.
- [Media preparation](../../cli/media/runtime.js) indexes reachable files once per revision, checks source ranges and validates overlap for direct and filtered video inputs. Both inputs must cover a multi-frame transition. A one-frame cut samples the outgoing frame immediately before the edit, if present, and the incoming frame at the edit. Inactive sources are transparent. A transition flattens transparency over its matte.
- Adapters supply normalized metadata and a timestamp index, decoded RGBA pictures, an encoder and a muxer. Runtime configuration accepts independent implementations through `adapters(config)`. The installed selectors are `THREEJS_PROBE=ffprobe`, `THREEJS_DECODER=ffmpeg-rgba`, `THREEJS_ENCODER=ffmpeg-libx264` and `THREEJS_MUXER=ffmpeg-mp4`. Unknown selections fail explicitly. Frames carry the source PTS, time base, dimensions, stride, row order, pixel format and color space. Each consumer owns its serialized copy. The decoder retains one picture per active source and releases it on inactivity or close.
- The desktop worker serves one graph revision through the main window. Playback coalesces pending seeks and the renderer updates reusable textures. The CLI delivers ordered PNGs with zero-based output timestamps in project frame units. The encoder streams H.264 Annex B without B frames. The muxer sets exact packet timestamps and durations. FFprobe checks the temporary file before replacement. The receipt records versions, capabilities, settings, source identity, timing and audio omission.
- [Integration tests](../../tests/video-render.test.js) use generated footage with audio, constant and variable intervals, repeated and reverse seeks, a transform, a transition, a title, a one-frame cut and a fractional-rate range. They exercise replacement adapters and failures. Run `node --test tests/*.test.js` and `cargo test --locked --manifest-path gui/src-tauri/Cargo.toml`.
- After a debug build, [the Windows smoke check](../../tests/video-webview.mjs) runs with `node tests/video-webview.mjs`. It uses an isolated WebView2 profile and the real Tauri bridge. WebView2 159.0.4402.72 and CLI Chromium agreed exactly on RGB at frames 10, 15, 20, 3 and 15 for 320×180 at 30 fps and 180×320 at 24000/1001 fps. The check allows two code values per channel before lossy encoding. Native IPC exported 30 frames lasting 1 and 1.25125 seconds. The check also exercised playback, graph reload, Library, Inspector, saved timing and detaching and docking Preview. Native save dialog interaction was outside the automated check.

### Measurements and limits

A synthetic 640×360, 30 fps H.264 source with a 1.1× transform took 18.35 seconds to export 300 frames on this host, about 16.3 fps. The earlier 6.746-second spike used generated graphics without the decoded input transfer. Peak Node resident memory during the measurement was about 180 MiB, excluding browser and media subprocesses. Across 25 iterations the base64 RGBA transfer into Chromium averaged 34.9 ms. Drawing a resident frame averaged 3.8 ms, drawing with PNG capture 13.2 ms, and drawing with capture and return 16.7 ms. Indexed source requests for frames 0, 1, 2, 150, 299, 3 and 3 took 71, 3, 3, 231, 242, 105 and 1 ms respectively, excluding index construction.

The first pass favors deterministic seeking. FFprobe scans the source with a 120-second timeout and a 128 MiB index response limit. Backward requests restart decoding by ordinal. Long clips or large frames can be slow. The software path assumes SDR and sRGB display, scales to the project frame, handles quarter-turn orientation and rejects HDR transfer functions PQ and HLG. GStreamer was unavailable. WebCodecs would require separate demux and mux support. Browser video elements and platform-specific codecs would add another timing and parity path. The shared adapter keeps the same frame selection across the two tested hosts.

## Acceptance checks

- [x] Existing schema-1 graphs load, preview and render with unchanged node and animation behavior.
- [x] The media runtime exposes stable, backend-neutral contracts for demux/inspection, decode/frame requests, frame delivery, encode and mux; tool-specific types and options do not leak into graph JSON or node definitions.
- [x] At least one tested backend combination can be selected through runtime/export configuration, and replacing a decoder or export adapter does not require changing a project graph, node definition or transition behavior.
- [x] A feasibility comparison records why the first backend combination was selected, including end-to-end throughput, seek behavior, platform support, frame-transfer cost, codec/container support and hardware-path availability. FFmpeg is evaluated as the suggested first candidate; no universal performance claim is assumed.
- [x] Export timestamps use the common project-time contract. The encoder receives ordered rendered frames and explicit timestamps; the muxer produces a finalized playable container. The render receipt identifies the adapters and versions used.
- [x] A project can reference a valid local video asset and reports missing, unreadable and unsupported sources before export.
- [x] A tested video source node can be assigned a source range, project start frame and visible duration. Its metadata and frame mapping are inspectable in the graph or CLI output.
- [x] The universal playhead can scrub and play the project. At a requested frame, every timed node evaluates against the same project time.
- [x] At specified project frames, cuts and transition endpoints select the expected source frames. Midpoints use the expected layers. Reverse seeks and repeated requests produce the same results.
- [x] Overlapping video source nodes provide the expected outgoing and incoming frames through transition start, middle and end. Missing source frames fail clearly without gaps or unintended repeated frames.
- [x] The existing `NODE-transition` can consume sampled video frames with its duration and alignment preserved. A title or other independent foreground layer remains visible across the edit.
- [x] The desktop editor can add and inspect video nodes, edit their timing properties, scrub to exact frames, save and reopen the project. It has one universal playhead and no video track or layer clip editing UI in this pass.
- [x] The CLI can render selected frames and encode a playable output with declared dimensions, frame rate and duration. Output timing and frames match the desktop runtime within the defined backend tolerance.
- [x] Invalid ranges, incompatible ports, unsupported codec/container combinations, decode errors and encode errors fail with actionable node or file context.
- [x] Decoded frame and texture resources are released after graph changes or project close. Existing renderer caches remain correct.
- [x] Graph JSON stays the only project-editable source. No scene-specific code is required.

## Related documents

- [Node-based media builder future study](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md)
- [2D transform animation](TASK-ORDER_2D_TRANSFORM_ANIMATION.md)
- [Transition effects](TASK-ORDER_TRANSITION_EFFECTS.md)
- [Typography effects](TASK-ORDER_TYPOGRAPHY_EFFECTS.md)
- [Three.js CLI node authoring](TASK-ORDER_THREEJS_CLI.md)
- [Node capabilities](../NODE_CAPABILITIES.md)

### External implementation references

- [FFmpeg command-line documentation](https://ffmpeg.org/ffmpeg.html)
- [GStreamer features and platform media integrations](https://gstreamer.freedesktop.org/features/)
- [MDN WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API)
