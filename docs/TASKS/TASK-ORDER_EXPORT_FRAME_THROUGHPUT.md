# Task order for faster video exports

**Status** — In progress. The MP4 input picture transport and bounded parallel media indexing are implemented and validated with three matched 300-frame comparisons. A separate PNG-sequence run was stopped after approximately 379 output images and exposed a large browser capture and return cost. The PNG output path, cold-start indexing, cancellation reporting and matched Adobe/DaVinci performance comparison remain open. The full documentary export is deferred.

**Created** — 2026-12-24

**Owner** — Three.js Scene Builder CLI, browser renderer and media runtime

## Objective

Reduce the time it takes to export stills, PNG sequences and the complete five-minute documentary at the requested resolution, frame rate and quality. Use short repeatable samples to identify and fix one measured bottleneck at a time, then measure the full five minutes after the short samples show stable improvements.

The first milestone is **at least 25% less frame-loop time** for the same 300 frames, with correct output and no regression in total export time. The paired comparisons exceed that target. Final acceptance requires a successful five-minute export and verified MP4 output.

The product performance goal is to approach the picture and export throughput of Adobe and DaVinci Resolve for an equivalent workload. There is no matched reference measurement yet. Compare on the same workstation with equivalent media, dimensions, frame rate, output format, quality and storage. Treat still-image output, PNG sequences and MP4 exports as separate comparisons.

## Execution update — 2026-12-24

The incoming picture payload was the dominant cost in the measured video fixture. MP4 export now defaults to a short-lived localhost RGBA transport. Chromium fetches only the current frame's pictures as binary data, while the existing base64 path remains available with `THREEJS_EXPORT_PICTURE_TRANSPORT=base64`. If the transport cannot start, export records the reason and uses base64; an error after a frame begins fails that export. The performance report and receipt identify the selected path, setup time, bytes served, picture count and browser fetch wait. Fetch wait is included in `webglRender`, so it is not an additional phase to sum.

| Documentary opening run | Frame loop | Overall export | Media indexing | Result |
| --- | ---: | ---: | ---: | --- |
| Base64 baseline | 106.573 s (2.815 fps) | 183.457 s | 75.575 s | 300 frames, 1280 × 720, 30 fps H.264 |
| Localhost RGBA candidate | 41.354 s (7.254 fps) | 114.556 s | 72.002 s | Same output settings and frame count |

The first pair reduced frame-loop time by 61.2% and overall export time by 37.6%. The candidate served 1.935 GB across 525 picture requests. Eight decoded checkpoints matched the baseline. FFprobe confirmed 300 ordered frames.

The reversed-order repeat used fresh files, with the RGBA candidate first and base64 second:

| Documentary opening run | Frame loop | Overall export | Media indexing | Result |
| --- | ---: | ---: | ---: | --- |
| Localhost RGBA candidate | 43.158 s (6.951 fps) | 140.799 s | 96.288 s | 300 frames, 1280 × 720, 30 fps H.264 |
| Base64 baseline | 121.147 s (2.476 fps) | 189.905 s | 67.601 s | Same output settings and frame count |

This repeat reduced frame-loop time by 64.4% and overall export time by 25.9%. All 300 decoded frame hashes matched between outputs. Both FFprobe reports show H.264 High, yuv420p, 1280 × 720, 30 fps and ten seconds. The candidate's frame-loop result was close to its first run (41.354–43.158 s); base64 varied more (106.573–121.147 s). Indexing varied from 67.601 to 96.288 s, so its absolute cost needs a focused profile rather than a single-run comparison.

Three paired 720p fixture rounds also completed. Median frame-loop rates were 54.054 vs 51.107 fps (base64 vs localhost RGBA) with no video, 6.206 vs 16.009 fps with one video, and 3.276 vs 10.453 fps with two videos. The still-only fixture showed no improvement, as expected. The video fixtures support the incoming-picture transport hypothesis.

The indexing profile found 68 unique assets (489,276,065 bytes; 11,281 frames). Sequential frame-level FFprobe scans took 71.231 s. A packet-only experiment took 5.813 s and matched packet count, PTS and duration for all 68 assets, but it was rejected because it cannot retain the existing per-frame dimension check. Four concurrent frame-level scans took 16.556 s and indexed the same 11,281 frames. The CLI now uses a bounded four-worker indexer and keeps the frame-level checks.

With that indexer, the matched third pair was:

| Documentary opening run | Frame loop | Overall export | Media indexing | Result |
| --- | ---: | ---: | ---: | --- |
| Base64 baseline | 124.721 s (2.405 fps) | 141.709 s | 15.575 s | 300 frames, 1280 × 720, 30 fps H.264 |
| Localhost RGBA candidate | 48.544 s (6.180 fps) | 68.884 s | 18.907 s | Same output settings and frame count |

This pair reduced frame-loop time by 61.1% and total export time by 51.4%. All 300 decoded frame hashes matched. The base64 and RGBA outputs both passed FFprobe checks. The candidate's phase totals were 11.246 s graph evaluation, 3.498 s source decoding, 33.611 s browser rendering, 0.175 s output writing and 0.295 s finalization.

A cached static-plan experiment reduced Node graph-evaluation time from 10.035 s to 0.075 s in a separate 300-frame sampler benchmark. Its export frame-loop time was 43.134 s, essentially the same as the earlier 43.158 s result without the cached plan, while the browser call grew to 37.095 s. The experiment was removed because it did not show a repeatable end-to-end improvement. The final focused suite passed 28 tests after the parallel index change. The full five-minute export is deferred for now and remains the final acceptance check.

The experiment uses a local-only `localhost` browser origin. The browser still needs a URL scheme internally to establish its origin; no public website or external service is involved.

## Frame path and latest capture sample — 2026-12-24

The current export has one setup path and a per-frame loop. The renderer page and WebGL context remain open across the export. The PNG sequence and MP4 paths share the browser renderer, but their incoming media-picture transport differs.

| Stage | What the system does | Current cost or behavior |
| --- | --- | --- |
| 1. Read and validate | Read the graph, validate it, and resolve the nodes and media sources needed by the export. | Graph setup is separate from drawing pixels. |
| 2. Index media | FFprobe scans reachable source videos and records frame timestamps, durations and dimensions. | The bounded four-worker indexer is implemented. A one-frame preview of this project still indexed all 68 sources and spent 15.952 s in indexing. A 375-frame sequence sample spent 23.517 s indexing. |
| 3. Start the renderer | Start Chromium through Playwright, open the renderer page and initialize the browser-side renderer. | In the one-frame sample, browser launch was 0.600 s and page setup was 0.332 s. In the sequence sample these were 0.357 s and 0.341 s. |
| 4. Build a frame plan | For each output frame, evaluate the graph and animation state to identify operations, values and active sources. | The 375-frame sample spent 13.289 s in graph evaluation, about 35 ms per frame on average. |
| 5. Resolve source pictures | Decode the source-video pictures needed for the frame and prepare their pixel data. | The 375-frame sample spent 4.681 s here, about 12.5 ms per frame. PNG sequence inputs currently travel in the plan as base64. MP4 input pictures use the localhost RGBA transport by default. |
| 6. Draw with Three.js | Send the plan and picture references to the browser. The browser prepares layers and issues Three.js/WebGL draws into the canvas. | The `graphDraw` timer measures CPU-side graph traversal and draw-call time; it does not by itself measure all GPU completion time. The 375-frame sample recorded 1.631 s of graph draw time. |
| 7. Capture the image | Convert the canvas into a PNG with `toDataURL('image/png')`, then extract the base64 text. | PNG capture took 9.171 s across the sample, about 24.5 ms per frame. Capture can include waiting for queued GPU work. |
| 8. Return and write | Return the PNG string through Playwright. Node converts base64 to bytes and writes a PNG file or sends PNG bytes to FFmpeg. | The 375-frame report put 94.001 s in `browserBridgeAndSerialization`. This residual combines plan and picture transfer, Playwright/browser dispatch, returned PNG serialization and unmeasured overhead. It does not isolate a single cause. |
| 9. Finish the output | For PNG sequences, finish writing frame files and the receipt. For MP4, FFmpeg encodes and muxes while frames are produced, then the CLI verifies and finalizes the file. | Short MP4 finalization was 0.295 s in the latest matched 300-frame sample. The stopped PNG sequence did not reach a complete export. |

The `webglRender` phase name means the full Playwright call from Node. Its nested browser timings include preparation, graph draw, PNG capture and a residual. Do not describe the whole `webglRender` duration as Three.js drawing, and do not add nested timing values to their parent phase.

| Latest run | Total and progress | Measured evidence |
| --- | --- | --- |
| One-frame PNG preview at frame 120 | 18.987 s total | Media indexing 15.952 s; browser launch 0.600 s; page setup 0.332 s; graph evaluation 0.001 s; source decode 0.295 s; browser call 0.470 s; output write 0.002 s. Inside the browser call, graph draw was about 0.131 s, PNG capture about 0.053 s and the residual about 0.272 s. The long wall time was dominated by indexing before drawing. |
| Stopped PNG sequence | 375 frames in the last performance checkpoint; 379 PNG files were present after stop | Reported elapsed time 149.710 s; frame loop 125.357 s; average frame-loop rate 2.991 fps. It recorded graph evaluation 13.289 s, source decode 4.681 s, `webglRender` 106.635 s and output write 0.342 s. Nested browser times were graph draw 1.631 s, PNG capture 9.171 s and bridge/serialization residual 94.001 s. |

The sequence was explicitly stopped. Its output folder contained 379 PNG files totalling 58,268,944 bytes. The performance report remained marked `running` at its last 375-frame checkpoint because interruption did not write a terminal status. Preserve these partial files unless the project owner asks to remove them. The observed average is about 154 KB per image, but frame sizes vary by content. Estimate final storage from representative samples across different scenes; a single frame is not a reliable full-project estimate.

The single-frame and sequence samples establish two separate costs: indexing dominates the cold one-frame preview, while the reported browser bridge and serialization residual dominates the measured sequence loop. The sample does not prove that Three.js draw calls cause the long export time or isolate which operation inside the residual is slow.

## Execution order

### Phase 1 — Confirm the transport improvement — complete

The two transport pairs are complete in both orders. A third pair under the new parallel indexer matched all 300 decoded frame hashes and FFprobe metadata. The frame-loop reduction is repeatable across all three pairs.

### Phase 2 — Rank the remaining costs — MP4 input profile complete; PNG output profile open

Use the receipts to rank startup and per-frame work separately. The indexing cost has been reduced. Investigate these areas in order of measured cost:

| Area | Current evidence | Planned improvement if confirmed |
| --- | --- | --- |
| PNG return, Playwright bridge and serialization | Stopped sequence: 94.001 s residual within 106.635 s `webglRender` and 125.357 s frame loop. The residual combines multiple operations. | Measure the pieces separately, then compare the existing base64 return with a bounded binary output path. Avoid claiming one residual component is the cause before isolating it. |
| Cold media indexing | One-frame preview: 15.952 s for 68 sources. Stopped sequence: 23.517 s. The existing four-worker implementation cut earlier indexing from about 71 s to about 16 s in one diagnostic. | Cache probe results with explicit file identity and invalidation, or index only sources required for a single-frame preview. Preserve PTS, duration and per-frame dimension checks. Design persistent cache ownership before implementation. |
| PNG capture and GPU wait | Stopped sequence: 9.171 s capture, 1.631 s graph draw. Capture may wait for queued GPU work. | Compare `toBlob()` plus direct binary delivery against render-target readback. Three.js recommends `readRenderTargetPixelsAsync()` where readback is required; measure the whole pipeline because asynchronous readback may not improve this workload. |
| Incoming pictures for PNG sequences | The PNG sequence path still embeds source pictures as base64. The optimized localhost RGBA input path currently defaults to MP4 export. | Extend and benchmark bounded binary input delivery for PNG sequences, keeping PTS, dimensions, orientation and color handling unchanged. |
| Source decode and seeking | Stopped sequence: 4.681 s over 375 frames, about 12.5 ms per frame. Latest matched MP4 candidate: 3.498 s over 300 frames. | Profile decoder open, seek, read and repeated timestamps before adding reuse or prefetch. Keep PTS selection correct and memory bounded. |
| Graph evaluation | Stopped sequence: 13.289 s over 375 frames. The cached-plan experiment reduced evaluation but did not improve end-to-end frame-loop time. | Revisit static-plan reuse only after the larger browser/output path is improved and a controlled sample shows an end-to-end benefit. |
| FFmpeg input and encoding | Latest short MP4 candidate wrote to FFmpeg in 0.175 s and finalized in 0.295 s; FFmpeg encodes concurrently. | If longer exports show PNG encoding or handoff is material, compare raw RGBA input to FFmpeg against PNG input. Keep quality and color behavior fixed and compare the complete export. |
| Browser/GPU configuration | No controlled hardware-acceleration comparison is recorded. | Record the active WebGL renderer/GPU and output pixel dimensions. Check that export uses hardware acceleration and avoids unintended device-pixel-ratio scaling or unneeded antialiasing. |

Do not combine candidate optimizations before each has a separate before/after result. If an area is too small to matter, record it as measured and leave it unchanged.

### Phase 3 — Implement measured follow-ups — partially complete

The MP4 incoming-picture transport and bounded parallel indexer are implemented and validated. The cached-plan trial was rejected because it did not show a repeatable end-to-end gain. Implement and measure follow-ups in this order:

1. **Separate the output costs.** Add timings for canvas capture/PNG encoding, Playwright return, Node conversion, disk/FFmpeg handoff and any backpressure. Preserve current parent/child timing boundaries and account for overlaps.
2. **Replace the returned base64 PNG path.** Benchmark browser `toBlob()` with a direct, bounded binary transfer to the local writer. Compare it with a `WebGLRenderTarget` and `readRenderTargetPixelsAsync()` path. Keep the fastest correct option; do not assume the async readback is faster.
3. **Extend binary input delivery to PNG sequences.** Reuse the existing localhost RGBA design for decoded source pictures where measurements confirm input transfer matters. Limit data to the current frame and release it after browser consumption.
4. **Improve cold one-frame startup.** Measure which source probes a single frame actually needs. Consider indexing only those sources for previews and caching metadata for unchanged files. Keep a persistent cache in its own design with explicit ownership, identity and invalidation.
5. **Pipeline bounded work.** Test decoding the next source picture while the current frame is captured or written. Keep a small bounded queue, preserve frame order and make cancellation release all buffers. Do not parallelize renderer use without proving it is correct and faster.
6. **Reuse renderer resources.** Confirm that textures, shaders, layers and render targets are reused and warmed before timed work. Keep one browser page and WebGL context for the export. Avoid first-use compilation or repeated uploads on later frames.
7. **Revisit graph and media work only when material.** The cached graph-plan experiment had no end-to-end win. Decode and graph changes need a repeatable full-loop improvement, not only a faster isolated phase.
8. **Check MP4 output alternatives.** If PNG capture or encoding remains significant, compare sending raw RGBA to FFmpeg with the current PNG input. Preserve pixel dimensions, order, color and quality, and compare complete exports.
9. **Fix interrupted-report status.** A stopped or cancelled render must leave a terminal performance-report status and accurate completed-frame count. It must not leave a report labelled `running` after process cleanup.
10. **Compare with the user's speed target.** Benchmark a matched workload against Adobe and DaVinci Resolve on the same workstation. Record each application's output settings and compare complete elapsed time and sustained throughput.

For every experiment, change one path at a time and keep an unchanged reference. Preserve timestamps, frame order, dimensions, color handling, audio omission, editor playback, bounded memory and failure cleanup. Keep project media and outputs in the owning documentary folder. Use a separate task order if an optimization changes broad renderer behavior or creates a persistent shared cache.

### Phase 4 — Validate the full documentary — deferred

When resumed, export all 9,000 frames. Record wall time, indexing, frame-loop throughput, peak memory if available, finalization, output settings and whether the export completed without intervention. Verify frame count, duration, dimensions, frame rate, codec, audio policy and representative visual checkpoints. Preserve the output and performance report in the documentary project's render folder. If the export cannot finish or has correctness issues, fix those before closing this order.

## Findings and working hypothesis

| Evidence | Finding | Implication |
| --- | --- | --- |
| Documentary, 523 of 9,000 frames at 1280 × 720 and 30 fps | The frame loop took 188.1 s. The full browser call took 159.2 s (about 85%), graph evaluation 22.5 s, source decoding 6.0 s and encoder handoff 0.27 s. | The old report cannot split the browser call. FFmpeg runs concurrently and the cancelled sample never reached finalization. |
| Synthetic 720p video, 30 frames at 3 fps | Of 5,547 ms in the browser call, 104 ms went to preparation, 125 ms to drawing, 510 ms to PNG capture and 4,808 ms (about 87%) to the residual. | The residual includes dispatch, serialization, transfers in both directions and other unmeasured work. It does not identify a direction or establish the documentary's bottleneck. |
| Documentary graph and source metadata | The graph has 204 nodes including 68 video sources and 14 compositions. The timeline has 76 animation clips. Two opening clips each supply 225 frames at 1280 × 720. | Active source count varies. Sending the graph and sending pixels have different costs. |
| CLI code | After the first frame, `build()` repeats validation and graph expansion. The CLI sends the plan and pictures through `page.evaluate` each frame and receives a base64 PNG. | Incoming picture transport and parallel indexing are implemented. Cached plan sampling did not improve total frame-loop time. |

One 1280 × 720 RGBA picture occupies 3,686,400 bytes. Base64 expands that to 4,915,200 characters. Two active pictures produce **9,830,400 characters per output frame** before the plan, protocol overhead and returned PNG. This calculation describes payload size. The experiment below measures its time cost.

## Benchmark method (completed for the short documentary range)

Run from the repository root using the owning project's absolute path in `$documentaryDir`. Give each run a fresh output name to preserve earlier reports.

```powershell
$graphFile = Join-Path $documentaryDir 'scene.graph.json'
node cli/main.js export $graphFile 0 299 renders/benchmark-opening-baseline-01.mp4
```

The inclusive range is ten seconds at 30 fps, enough to produce both the checkpoint file and final receipt. It covers these changes in the opening composition.

| Frames | Content | What to check |
| --- | --- | --- |
| 0–10 | Opening black clip | First frame setup and one input |
| 11–235 | Disclaimer and background plate | Two simultaneous inputs, shared foreground, masks, transforms and composites |
| 236–299 | Pause before the ident | Return to one input and removal of both previous textures from the image |

1. Record the Git revision, graph and media identity, machine, browser, FFmpeg version, encoder settings and frame range. Use the same environment for each comparison and avoid concurrent exports.
2. Capture frame loop seconds, ms per frame, throughput, all phase totals and the four browser timings. Separate first frame setup from subsequent frames in diagnostic runs. Report indexing, finalization and total elapsed time as well. The old 77.3 s indexing cost may recur even for a short range because preflight indexes reachable sources.
3. Compare against a temporary 720p fixture with no video, one video and two simultaneous videos. Keep the visible result and graph workload as similar as practical. Use the fixture for iteration and reserve documentary runs for the baseline and promising candidates.

## Diagnostic method for remaining bottlenecks

Use a diagnostic harness outside normal exports. Warm up the page, reuse representative plans and pictures from each segment, then repeat the following calls in alternating order. Record median and spread. Keep the browser, payloads and call count fixed within each comparison.

| Comparison | Hold constant | Vary |
| --- | --- | --- |
| Dispatch and plan | Return a small acknowledgement without drawing | Empty call versus the actual plan without picture bytes |
| Incoming pictures | Same plan and small acknowledgement | Add one or two actual base64 pictures. Read their lengths in the page to confirm receipt. |
| Outgoing PNG | Same input, draw and PNG capture | Return the payload length versus the full PNG. Both variants must create the same PNG. |

Record active picture count, raw bytes, base64 lengths, approximate plan size and PNG size. Keep size estimation outside the timed loop. These differences estimate incremental costs and can overlap. Do not add them to the existing phase totals. Keep incomplete frames and diagnostic calls out of production MP4s.

## Implemented transport details

**Preferred first experiment if incoming pictures dominate** — Deliver decoded RGBA bytes directly to the browser and keep the plan and PNG return path unchanged for the comparison.

1. Add an internal export option for raw pictures in `cli/media/runtime.js`. Preserve the current base64 path as the reference. Keep presentation timestamps, composition clocks, dimensions, stride, orientation and color handling identical.
2. Prototype a temporary loopback HTTP endpoint owned by the export process. Serve only the current frame's buffers. Let Chromium fetch them as `ArrayBuffer` values and pass typed views to `updateVideo`. Keep Playwright for control and metadata. The installed Playwright implementation converts buffers passed to `route.fulfill` to base64, so that shortcut would retain a conversion we want to measure.
3. Bind to an ephemeral port on localhost. Restrict the existing page route to the exact session endpoint alongside its local assets, allow only the renderer origin, use a random session token and disable caching. Verify the browser's origin and request restrictions with the actual renderer page. Reject unrelated requests, old frame IDs and incorrect byte counts. Never serve file paths or log tokens.
4. Allow one frame in flight. Hold decoder storage until the browser consumes it, then release it before the next read. Clear inactive inputs. Close the endpoint and release buffers on success, cancellation, browser failure and encoder failure. Keep the existing path available when setup is unavailable and record which path ran. Fail clearly on a mid-frame error.
5. Measure the full frame loop including any work moved outside `page.evaluate`. Preserve existing timing definitions. Report new waits separately with their overlap identified. A smaller browser residual alone does not establish a speedup.

The export also indexes unique media sources with at most four FFprobe frame scans in flight. It keeps frame-level PTS, duration and dimension validation. A packet-only fast path was measured but not retained because it could not preserve per-frame dimension checks.

**Choose a different first experiment if the measurements point elsewhere.**

| Dominant cost | Next experiment |
| --- | --- |
| Media indexing | Profile reachable-source discovery and timestamp indexing. Identify repeated file scans or probes before proposing reuse. |
| Source decode or seeking | Instrument decoder open, seek and read costs separately; test repeated and overlapping source samples while preserving PTS selection. |
| Plan transfer or graph evaluation | Validate the export graph once, reuse a static plan and sample animation bindings with the shared frame evaluator. Compare against `build(graph, dir, frame)` for nested clocks, linked properties, transitions and nonzero starts. Preserve strict export validation and local asset routing. |
| Returning the PNG | Compare returning PNG bytes over a bounded binary channel with the existing base64 return. Keep FFmpeg's PNG input and encoder settings fixed. Measure capture and return together as well as separately. |
| PNG capture or graph drawing | Profile capture waits and render passes separately. WebGL may defer GPU work until capture. Use that evidence to choose a capture or rendering change. |
| FFmpeg write or finalization | Profile encoder throughput, pipe backpressure, mux completion and verification on the full range before changing encoding settings. |
| No clear winner | Repeat controlled comparisons and inspect variability before introducing a new transport. |

## Acceptance checks (full documentary and speed parity still pending)

- Run baseline and candidate on identical inputs. Alternate the order over at least three paired short fixture runs. Compare the documentary opening twice, reversing the run order on the second pair. Record each result, the median and the range. Repeat if the observed gain is close to run-to-run variation.
- Compare decoded RGBA pixels before lossy encoding for every fixture frame and documentary frames 0, 10, 11, 12, 120, 235, 236 and 299. Use the same browser and machine. Verify identical pixels, including both sides of each cut. Check fractional rates, overlapping inputs, repeated source pictures and nonzero export starts.
- Verify the final MP4 with FFprobe. Require 300 ordered frames at 1280 × 720, 30 fps, ten seconds, matching H.264 settings and the same audio omission policy. Check frame order against the baseline by decoding the output. Verify cancellation, cleanup, bounded memory and preservation of an existing destination on failure.
- Confirm CLI progress, receipts and checkpoints remain usable. Run the focused video and effects checks and `git diff --check`. Record the before and after results in the study, including any regressions and which path actually ran.
- Enable a candidate by default only after correct output and a repeatable improvement in documentary frame loop and total export time. Report the percentage saved as `100 × (baseline seconds − candidate seconds) / baseline seconds`. If the gain falls short of the milestone, document the gap and remeasure the remaining costs before combining changes.
- Benchmark still preview, PNG sequence and MP4 separately. For each comparison, hold the graph, media, dimensions, frame range, format and quality constant. Record cold-start time, frame-loop rate, output size and complete elapsed time.
- Compare an equivalent Adobe and DaVinci Resolve workload on the same machine. Record the application version, settings and storage target. State the measured speed gap; do not claim parity from Three.js draw timing alone.
- Test the stop/cancel path and confirm the report ends as cancelled, partial outputs remain identifiable and the renderer, writer and temporary local transport are cleaned up.
- For storage estimates, sample representative frames from multiple visual sections and report their range and average. Do not extrapolate a full project from one frame.

## Ownership and boundaries

Scene Builder owns the CLI, renderer, transport, reusable fixtures and study. VPS owns the documentary graph, source media, exports and reports. Keep temporary fixtures outside the checkout and project outputs under the project's `renders` directory. Commit only reusable code, checks and summarized findings.

Keep graph JSON, editor playback, preview and PNG sequence behavior compatible. Preserve frame sampling, resolution, color, encoder quality and output order. Keep the existing offline export path. Do not add persistent services or hardware encoder changes. A persistent media index cache requires a separate design with file identity and invalidation rules. The five-minute export is the final acceptance step, not part of the short benchmark iteration.

## Related documents and code

- [Export frame timing breakdown](TASK-ORDER_EXPORT_FRAME_TIMING_BREAKDOWN.md)
- [Documentary and synthetic measurements](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md#documentary-sample)
- [Reading export timings](../../cli/README.md#reading-export-timings)
- [CLI export loop](../../cli/render.js), [media runtime](../../cli/media/runtime.js) and [browser renderer](../../cli/browser/render.js)
- [Playback plan](../../cli/playback.js), [frame evaluator](../../cli/browser/motion.js) and [FFmpeg adapters](../../cli/media/adapters/ffmpeg.js)
- [Three.js WebGLRenderer readback APIs](https://threejs.org/docs/pages/WebGLRenderer), [MDN canvas `toBlob()`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob) and [MDN WebGL performance guidance](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
