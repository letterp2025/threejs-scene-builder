# Task order for faster video exports

**Status** — In progress. Localhost RGBA transport and bounded parallel indexing are implemented. Three matched short-segment comparisons preserve output and exceed the frame-loop target. Remaining browser costs and the full five-minute acceptance are pending; the full render is deferred for now.

**Created** — 2026-12-24

**Owner** — Three.js Scene Builder CLI, browser renderer and media runtime

## Objective

Reduce the time it takes to export the complete five-minute documentary at the requested resolution, frame rate and quality. Use the first ten seconds as a repeatable performance sample, and measure the full five minutes after the short sample has a stable improvement. Optimize one measured bottleneck at a time.

The first milestone is **at least 25% less frame-loop time** for the same 300 frames, with correct output and no regression in total export time. The paired comparisons exceed that target. Final acceptance requires a successful five-minute export and verified MP4 output.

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

## Execution order

### Phase 1 — Confirm the transport improvement — complete

The two transport pairs are complete in both orders. A third pair under the new parallel indexer matched all 300 decoded frame hashes and FFprobe metadata. The frame-loop reduction is repeatable across all three pairs.

### Phase 2 — Rank the remaining costs — short-sample profile complete

Use the receipts to rank startup and per-frame work separately. The indexing cost has been reduced. Investigate these areas in order of measured cost:

| Area | Current evidence | Planned improvement if confirmed |
| --- | --- | --- |
| Browser bridge and serialization | 22.391 s residual in the latest candidate browser call, including 10.368 s fetch wait | Separate fetch wait, plan transfer, dispatch and returned PNG serialization. The input transport already removed most of the previous base64 residual. Measure remaining contributions before changing the transport again. |
| Graph evaluation | 11.246 s in the latest 300-frame candidate | The cached-plan experiment moved this work into the browser without a repeatable frame-loop gain. Leave the current implementation until a new experiment shows an end-to-end benefit. |
| Browser drawing and PNG capture | 1.498 s graph draw and 9.661 s capture in the latest candidate | Profile GPU wait and capture separately. Optimize only if a controlled comparison shows a useful gain. |
| Source decode and seeking | 3.498 s source decode in the latest candidate; media indexing is separate | Profile decoder reads, seeks and repeated timestamps only if longer-range data shows the cost grows materially. Reuse or batch decoded pictures only with correct PTS selection and bounded memory. |
| PNG return and FFmpeg handoff | 0.175 s output writing; PNG return/serialization is inside browser residual | Compare bounded binary PNG return only if measurements isolate material return overhead. Keep FFmpeg's PNG input and encoder quality fixed. |
| Encoding and finalization | 0.295 s finalization after the last frame in the latest short run; FFmpeg encodes concurrently | Record encoder settings and full-run finalization. Do not change codec, quality or muxing unless the full export shows this is significant. |

Do not combine candidate optimizations before each has a separate before/after result. If an area is too small to matter, record it as measured and leave it unchanged.

### Phase 3 — Implement measured follow-ups — partially complete

The picture transport and bounded parallel indexer are implemented and tested. The cached-plan trial was rejected because it did not show a repeatable end-to-end gain. For any further bottleneck, write a focused implementation change and checks before changing code. Preserve timestamps, frame order, dimensions, color handling, audio omission, editor playback and failure cleanup. Keep project media and outputs in the owning documentary folder. Use a separate task order when an optimization changes data formats, cache ownership or broad renderer behavior.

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

## Acceptance checks (full documentary still pending)

- Run baseline and candidate on identical inputs. Alternate the order over at least three paired short fixture runs. Compare the documentary opening twice, reversing the run order on the second pair. Record each result, the median and the range. Repeat if the observed gain is close to run-to-run variation.
- Compare decoded RGBA pixels before lossy encoding for every fixture frame and documentary frames 0, 10, 11, 12, 120, 235, 236 and 299. Use the same browser and machine. Verify identical pixels, including both sides of each cut. Check fractional rates, overlapping inputs, repeated source pictures and nonzero export starts.
- Verify the final MP4 with FFprobe. Require 300 ordered frames at 1280 × 720, 30 fps, ten seconds, matching H.264 settings and the same audio omission policy. Check frame order against the baseline by decoding the output. Verify cancellation, cleanup, bounded memory and preservation of an existing destination on failure.
- Confirm CLI progress, receipts and checkpoints remain usable. Run the focused video and effects checks and `git diff --check`. Record the before and after results in the study, including any regressions and which path actually ran.
- Enable a candidate by default only after correct output and a repeatable improvement in documentary frame loop and total export time. Report the percentage saved as `100 × (baseline seconds − candidate seconds) / baseline seconds`. If the gain falls short of the milestone, document the gap and remeasure the remaining costs before combining changes.

## Ownership and boundaries

Scene Builder owns the CLI, renderer, transport, reusable fixtures and study. VPS owns the documentary graph, source media, exports and reports. Keep temporary fixtures outside the checkout and project outputs under the project's `renders` directory. Commit only reusable code, checks and summarized findings.

Keep graph JSON, editor playback, preview and PNG sequence behavior compatible. Preserve frame sampling, resolution, color, encoder quality and output order. Keep the existing offline export path. Do not add persistent services or hardware encoder changes. A persistent media index cache requires a separate design with file identity and invalidation rules. The five-minute export is the final acceptance step, not part of the short benchmark iteration.

## Related documents and code

- [Export frame timing breakdown](TASK-ORDER_EXPORT_FRAME_TIMING_BREAKDOWN.md)
- [Documentary and synthetic measurements](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md#documentary-sample)
- [Reading export timings](../../cli/README.md#reading-export-timings)
- [CLI export loop](../../cli/render.js), [media runtime](../../cli/media/runtime.js) and [browser renderer](../../cli/browser/render.js)
- [Playback plan](../../cli/playback.js), [frame evaluator](../../cli/browser/motion.js) and [FFmpeg adapters](../../cli/media/adapters/ffmpeg.js)
