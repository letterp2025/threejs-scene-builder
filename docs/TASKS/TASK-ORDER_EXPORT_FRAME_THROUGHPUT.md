# Task order for faster video exports

**Status** — Implemented and focused checks pass. One reversed-order documentary comparison remains before the study is fully closed.

**Created** — 2026-12-24

**Owner** — Three.js Scene Builder CLI, browser renderer and media runtime

## Objective

Reduce the time it takes to export an MP4 at the requested resolution, frame rate and quality. Start with the first ten seconds of the documentary. Measure how much time the CLI spends sending source pictures to Chromium and returning finished frames. Optimize the largest confirmed cost first.

The proposed first milestone is **25% less frame loop time** for the same 300 frames. That would mean about 3.7 rendered frames per second if the new baseline matches the historical 2.78 fps. Use the new paired runs to judge the gain. Record total export time separately so a slower startup or finalization stays visible.

## Execution update — 2026-12-24

The incoming picture payload was the dominant cost in the measured video fixture. MP4 export now defaults to a short-lived localhost RGBA transport. Chromium fetches only the current frame's pictures as binary data, while the existing base64 path remains available with `THREEJS_EXPORT_PICTURE_TRANSPORT=base64`. If the transport cannot start, export records the reason and uses base64; an error after a frame begins fails that export. The performance report and receipt identify the selected path, setup time, bytes served, picture count and browser fetch wait. Fetch wait is included in `webglRender`, so it is not an additional phase to sum.

| Documentary opening run | Frame loop | Overall export | Media indexing | Result |
| --- | ---: | ---: | ---: | --- |
| Base64 baseline | 106.573 s (2.815 fps) | 183.457 s | 75.575 s | 300 frames, 1280 × 720, 30 fps H.264 |
| Localhost RGBA candidate | 41.354 s (7.254 fps) | 114.556 s | 72.002 s | Same output settings and frame count |

This first pair reduced frame-loop time by 61.2% and overall export time by 37.6%. The candidate served 1.935 GB across 525 picture requests. Decoded RGBA pixels matched the baseline at frames 0, 10, 11, 12, 120, 235, 236 and 299. FFprobe confirmed 300 ordered frames. This is one documentary pair; rerun in reverse order to check for run-order effects before closing the order.

Three paired 720p fixture rounds also completed. Median frame-loop rates were 54.054 vs 51.107 fps (base64 vs localhost RGBA) with no video, 6.206 vs 16.009 fps with one video, and 3.276 vs 10.453 fps with two videos. The still-only fixture showed no improvement, as expected. The video fixtures support the incoming-picture transport hypothesis.

The focused suite completed with 22 passing tests, including transport access checks, editor localhost routing, video export receipt reporting and encoder-failure cleanup. `git diff --check` passed. Media indexing remains around 72 seconds for this short range and is the next measured cost to study; indexing changes are outside this implementation.

The experiment uses a local-only `localhost` browser origin. The browser still needs a URL scheme internally to establish its origin; no public website or external service is involved.

### Remaining work

1. Repeat the documentary comparison in reverse order with fresh outputs and the same graph, browser, FFmpeg settings and machine.
2. Recheck the same decoded frames and FFprobe metadata, then update this order and the study with the second pair.
3. If the repeated pair confirms the gain, close this task order. Study the remaining media indexing cost separately.

## Findings and working hypothesis

| Evidence | Finding | Implication |
| --- | --- | --- |
| Documentary, 523 of 9,000 frames at 1280 × 720 and 30 fps | The frame loop took 188.1 s. The full browser call took 159.2 s (about 85%), graph evaluation 22.5 s, source decoding 6.0 s and encoder handoff 0.27 s. | The old report cannot split the browser call. FFmpeg runs concurrently and the cancelled sample never reached finalization. |
| Synthetic 720p video, 30 frames at 3 fps | Of 5,547 ms in the browser call, 104 ms went to preparation, 125 ms to drawing, 510 ms to PNG capture and 4,808 ms (about 87%) to the residual. | The residual includes dispatch, serialization, transfers in both directions and other unmeasured work. It does not identify a direction or establish the documentary's bottleneck. |
| Documentary graph and source metadata | The graph has 204 nodes including 68 video sources and 14 compositions. The timeline has 76 animation clips. Two opening clips each supply 225 frames at 1280 × 720. | Active source count varies. Sending the graph and sending pixels have different costs. |
| CLI code | After the first frame, `build()` repeats validation and graph expansion. The CLI sends the plan and base64 pictures through `page.evaluate` each frame and receives a base64 PNG. | Investigate picture transport first. Reusing the graph plan is a separate opportunity. |

One 1280 × 720 RGBA picture occupies 3,686,400 bytes. Base64 expands that to 4,915,200 characters. Two active pictures produce **9,830,400 characters per output frame** before the plan, protocol overhead and returned PNG. This calculation describes payload size. The experiment below measures its time cost.

## Phase 1 — Establish the documentary baseline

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

## Phase 2 — Isolate the expensive direction

Use a diagnostic harness outside normal exports. Warm up the page, reuse representative plans and pictures from each segment, then repeat the following calls in alternating order. Record median and spread. Keep the browser, payloads and call count fixed within each comparison.

| Comparison | Hold constant | Vary |
| --- | --- | --- |
| Dispatch and plan | Return a small acknowledgement without drawing | Empty call versus the actual plan without picture bytes |
| Incoming pictures | Same plan and small acknowledgement | Add one or two actual base64 pictures. Read their lengths in the page to confirm receipt. |
| Outgoing PNG | Same input, draw and PNG capture | Return the payload length versus the full PNG. Both variants must create the same PNG. |

Record active picture count, raw bytes, base64 lengths, approximate plan size and PNG size. Keep size estimation outside the timed loop. These differences estimate incremental costs and can overlap. Do not add them to the existing phase totals. Keep incomplete frames and diagnostic calls out of production MP4s.

## Phase 3 — Implement one measured change at a time

**Preferred first experiment if incoming pictures dominate** — Deliver decoded RGBA bytes directly to the browser and keep the plan and PNG return path unchanged for the comparison.

1. Add an internal export option for raw pictures in `cli/media/runtime.js`. Preserve the current base64 path as the reference. Keep presentation timestamps, composition clocks, dimensions, stride, orientation and color handling identical.
2. Prototype a temporary loopback HTTP endpoint owned by the export process. Serve only the current frame's buffers. Let Chromium fetch them as `ArrayBuffer` values and pass typed views to `updateVideo`. Keep Playwright for control and metadata. The installed Playwright implementation converts buffers passed to `route.fulfill` to base64, so that shortcut would retain a conversion we want to measure.
3. Bind to an ephemeral port on localhost. Restrict the existing page route to the exact session endpoint alongside its local assets, allow only the renderer origin, use a random session token and disable caching. Verify the browser's origin and request restrictions with the actual renderer page. Reject unrelated requests, old frame IDs and incorrect byte counts. Never serve file paths or log tokens.
4. Allow one frame in flight. Hold decoder storage until the browser consumes it, then release it before the next read. Clear inactive inputs. Close the endpoint and release buffers on success, cancellation, browser failure and encoder failure. Keep the existing path available when setup is unavailable and record which path ran. Fail clearly on a mid-frame error.
5. Measure the full frame loop including any work moved outside `page.evaluate`. Preserve existing timing definitions. Report new waits separately with their overlap identified. A smaller browser residual alone does not establish a speedup.

**Choose a different first experiment if the measurements point elsewhere.**

| Dominant cost | Next experiment |
| --- | --- |
| Plan transfer or graph evaluation | Validate the export graph once, reuse a static plan and sample animation bindings with the shared frame evaluator. Compare against `build(graph, dir, frame)` for nested clocks, linked properties, transitions and nonzero starts. Preserve strict export validation and local asset routing. |
| Returning the PNG | Compare returning PNG bytes over a bounded binary channel with the existing base64 return. Keep FFmpeg's PNG input and encoder settings fixed. Measure capture and return together as well as separately. |
| PNG capture or graph drawing | Profile capture waits and render passes separately. WebGL may defer GPU work until capture. Use that evidence to choose a capture or rendering change. |
| No clear winner | Repeat controlled comparisons and inspect variability before introducing a new transport. |

## Phase 4 — Verify quality and decide whether to enable the change

- Run baseline and candidate on identical inputs. Alternate the order over at least three paired short fixture runs. Compare the documentary opening twice, reversing the run order on the second pair. Record each result, the median and the range. Repeat if the observed gain is close to run-to-run variation.
- Compare decoded RGBA pixels before lossy encoding for every fixture frame and documentary frames 0, 10, 11, 12, 120, 235, 236 and 299. Use the same browser and machine. Verify identical pixels, including both sides of each cut. Check fractional rates, overlapping inputs, repeated source pictures and nonzero export starts.
- Verify the final MP4 with FFprobe. Require 300 ordered frames at 1280 × 720, 30 fps, ten seconds, matching H.264 settings and the same audio omission policy. Check frame order against the baseline by decoding the output. Verify cancellation, cleanup, bounded memory and preservation of an existing destination on failure.
- Confirm CLI progress, receipts and checkpoints remain usable. Run the focused video and effects checks and `git diff --check`. Record the before and after results in the study, including any regressions and which path actually ran.
- Enable a candidate by default only after correct output and a repeatable improvement in documentary frame loop and total export time. Report the percentage saved as `100 × (baseline seconds − candidate seconds) / baseline seconds`. If the gain falls short of the milestone, document the gap and remeasure the remaining costs before combining changes.

## Ownership and boundaries

Scene Builder owns the CLI, renderer, transport, reusable fixtures and study. VPS owns the documentary graph, source media, exports and reports. Keep temporary fixtures outside the checkout and project outputs under the project's `renders` directory. Commit only reusable code, checks and summarized findings.

Keep graph JSON, editor playback, preview and PNG sequence behavior compatible. Preserve frame sampling, resolution, color, encoder quality and output order. Keep the existing offline export path. This order excludes a full five-minute export, persistent services, hardware encoder changes and a media index cache. Revisit startup indexing separately using the measured startup cost.

## Related documents and code

- [Export frame timing breakdown](TASK-ORDER_EXPORT_FRAME_TIMING_BREAKDOWN.md)
- [Documentary and synthetic measurements](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md#documentary-sample)
- [Reading export timings](../../cli/README.md#reading-export-timings)
- [CLI export loop](../../cli/render.js), [media runtime](../../cli/media/runtime.js) and [browser renderer](../../cli/browser/render.js)
- [Playback plan](../../cli/playback.js), [frame evaluator](../../cli/browser/motion.js) and [FFmpeg adapters](../../cli/media/adapters/ffmpeg.js)
