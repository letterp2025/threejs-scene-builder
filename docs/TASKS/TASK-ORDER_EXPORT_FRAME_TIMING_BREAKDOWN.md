# Task Order: Export Frame Timing Breakdown

**Status:** Implemented and verified

**Created:** 2026-12-24
**Owner:** Three.js Scene Builder CLI and browser renderer

## Objective

Break down the CLI's current `webglRender` timing so an export report can distinguish browser-side graph preparation, graph drawing, PNG capture, and the remaining Playwright round-trip overhead. Keep the current end-to-end timing so the new measurements can be compared with existing reports.

This task adds diagnostic measurements only. It does not optimize rendering or encoding.

## Current findings

The five-minute documentary sample was exported at 1280 × 720 and 30 fps (9,000 requested frames) and stopped after 523 frames:

- Media indexing took 77.3 seconds.
- The frame loop took 188.1 seconds, averaging 2.78 frames per second.
- Graph evaluation took 22.5 seconds.
- Source decoding took 6.0 seconds.
- `webglRender` took 159.2 seconds.
- Encoder handoff took 0.27 seconds.
- The export did not reach encode finalization and verification.

Reading the code shows that `webglRender` is not a pure WebGL draw measurement. In `cli/render.js`, it surrounds the full `page.evaluate` call. That call includes sending the frame plan and decoded picture payload into Chromium, executing the browser renderer, capturing the canvas as a PNG data URL, and returning the PNG payload to Node. The old sample therefore shows that this whole browser round trip was the largest measured per-frame bucket, but it does not show which part inside the bucket dominated.

The current execution path is:

```text
Per frame:
  graph plan build or clone
  FFmpeg source frame decode and Node-side base64 conversion
  Playwright transfer into the browser
  browser renderer preparation and texture updates
  recursive graph paint and Three.js render calls
  canvas PNG capture and base64 extraction
  Playwright return to Node
  Node PNG buffer conversion and FFmpeg pipe write

While frames are being produced:
  FFmpeg PNG decode → H.264 encode → MP4 mux

After the final frame:
  encoder and muxer finish → FFprobe verification → output rename
```

`outputWrite` measures the Node-side PNG buffer conversion and awaited write to the FFmpeg input pipe. Encoding and muxing happen concurrently with frame production; the write timing is not total codec work. `encodeAndVerify` runs after the last frame and includes final encoder and muxer completion, metadata inspection, validation, and rename. The stopped sample did not measure that final phase.

## Requirements

1. Keep `phaseMilliseconds.webglRender` as the full Node-observed `page.evaluate` wall time for compatibility with existing reports.
2. Add an aggregated breakdown to the performance summary and render receipt with these fields:
   - `renderPreparation`: browser-side renderer and camera setup, reachable layer creation, and per-frame source data conversion and texture update marking.
   - `graphDraw`: synchronous graph traversal and Three.js render calls, including any lazy render-target allocation or shader setup triggered by those calls.
   - `pngCapture`: `canvas.toDataURL('image/png')` and extraction of the base64 PNG payload.
   - `browserBridgeAndSerialization`: the remaining Playwright round-trip time after subtracting the measured browser subphases.
3. Accumulate each breakdown field across rendered frames in milliseconds, matching the existing aggregate phase timing model.
4. Treat `browserBridgeAndSerialization` as a residual. Its description must include plan and picture transfer, Playwright/browser dispatch, returned PNG serialization, and small unmeasured overhead; do not call it a pure transfer measurement.
5. Explain that `graphDraw` is CPU-observed wall time around JavaScript and WebGL calls. WebGL may execute GPU work asynchronously, so it is not a direct GPU execution measurement.
6. Preserve the existing renderer API for callers that only need a PNG string, or provide a separate timed entry point for the CLI.
7. Document the new report fields and correct the study's interpretation of the old 159.2-second measurement.
8. Do not change render output, frame scheduling, encoder settings, media sampling, or project graph formats.

## Implementation phases

### Phase 1: Measure browser-side subphases

Add internal timing around browser renderer preparation, the graph paint call, and PNG capture. Return the PNG and timing values from the timed browser entry point. Keep timings in milliseconds and avoid comparing absolute browser and Node clock timestamps; compare durations only.

### Phase 2: Aggregate in the CLI

Measure the full `page.evaluate` call as before. Aggregate the returned browser subphase durations and calculate the bridge/serialization residual from the outer round-trip duration. Include the breakdown in both the checkpointed performance report and final render receipt through the shared performance summary.

### Phase 3: Document metric boundaries

Update `cli/README.md` and the media-builder study to explain each metric, which operations overlap, the residual nature of bridge timing, and the asynchronous GPU timing limitation. Retain the historical sample as a coarse measurement and state that it cannot be retroactively split into subphases.

### Phase 4: Verify with a short fixture

Run the existing focused video-render checks and one short synthetic export if needed to inspect a real performance report and receipt. Confirm all subphase values are finite, non-negative, in milliseconds, and do not exceed the full `webglRender` wall time except for small measurement-boundary variance. Do not rerun the five-minute documentary export as part of this implementation check.

## Data ownership

- Timing instrumentation, CLI reports, and documentation belong in this repository.
- Documentary project graphs, source media, renders, and project-specific performance reports remain with the documentary project in VPS.
- Use a temporary synthetic fixture for implementation verification; do not add generated video or benchmark output to this repository.

## Boundaries

- This task does not optimize graph drawing, browser transport, PNG capture, source decoding, or FFmpeg.
- This task does not claim to measure GPU execution time. GPU timer queries or a dedicated GPU profiling study would be separate work.
- This task does not measure total H.264 CPU time during the frame loop. The encoder runs concurrently, and `outputWrite` measures pipe handoff/backpressure only.
- Do not run a long documentary export for acceptance.

## Acceptance checks

- Existing `webglRender` total remains available and retains its current meaning as a full browser-call wall time.
- The performance JSON and receipt include the four documented browser breakdown fields.
- The first frame's layer creation and setup time is accounted under `renderPreparation`; lazy GPU work triggered during graph painting stays under `graphDraw`.
- PNG creation is measured separately from the Node-side FFmpeg write.
- The bridge/serialization field is labelled as a residual, not pure data-transfer time.
- A short synthetic export completes with valid output and populated timing fields.
- Relevant CLI checks pass; `git diff --check` passes; staged files are limited to implementation and documentation changes for this task.

## Verification results

The CLI now writes `webglRenderBreakdownMilliseconds` alongside `phaseMilliseconds` in checkpoint metrics, receipt performance and the CLI result. The four durations subdivide the existing `webglRender` total. The browser's `render(plan)` still returns a base64 PNG string.

- The focused video and effects checks passed. The fractional-rate export check now verifies finite, non-negative durations and compares their sum with the browser total.
- A temporary 1280 × 720 test pattern export produced a verified H.264 MP4 with 30 frames at 3 fps. The running checkpoint at 25 frames and the final report both reconciled with their respective browser totals. The final breakdown matched the receipt and CLI result.
- The synthetic browser total was 5,547.05 ms. Preparation took 104.30 ms, drawing 125.00 ms, PNG capture 509.80 ms and the residual 4,807.95 ms. The [study](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md#measuring-the-browser-call) explains the limits of this measurement.
- The temporary fixture and outputs were removed. The documentary was not rerun.

## Related documents

- [Node-Based Media Builder Study](../STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md)
- [CLI and Runtime Guide](../../cli/README.md)
- [Export timing implementation](../../cli/render.js)
- [Browser frame renderer](../../cli/browser/render.js)
