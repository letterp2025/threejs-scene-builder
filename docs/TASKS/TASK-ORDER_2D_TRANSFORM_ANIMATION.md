# Task order for animating a 2D transform

- **ID** THREEJS-MOTION-001
- **Status** Completed 2026-12-20
- **Created** 2026-12-19

## Objective and evidence

Let an author pan, zoom or turn a whole layer in its own plane over a fixed interval. [The Unsent Letter](../../sample-project/unsent-letter/README.md) needed a textured mesh to turn a print. That technique brings perspective and lighting with it. A slow push into the envelope should keep the original colors. [Last Light](../../sample-project/last-light/README.md) could move its cloud group as one layer instead of editing several rectangle positions.

## Workflow and ownership

1. Connect any layer to an existing `NODE-transform` and frame it at the starting pose.
2. Select the transform in the editor or target it by ID in the CLI. Attach an [ANM-transform-2d](../../library/animations/ANM-transform-2d/animation.json) clip. Enter frame start, duration and relative changes in X, Y, scale and angle.
3. Scrub, revise the clip in Inspector, reopen and export. Keep the asset, graph settings, transform instance and timeline in the owning project. Store one canonical animation definition in `library/animations/` and share its evaluation across CLI and desktop playback.

## Scope and implementation phases

1. **Definition and validation.** Use the existing linear track mode with numeric deltas `dx`, `dy` in pixels, `dScale` in additive scale units and `dAngle` in degrees, each defaulting to zero. Validate target properties, base and final values, instance IDs, frame bounds, connected writers and overlapping clips. Reserve all four properties even when a delta is zero.
2. **Renderer.** Verify the values reach both render paths. [Filter construction](../../cli/browser/filters.js) initializes center, zoom and axis. [The drawing loop](../../cli/browser/render.js) caches these layers. Refresh transform uniforms from each sampled operation before drawing, including the angle-derived axis. Test backward seeks and repeated exports.
3. **CLI and editor.** Exercise discovery, attach, edit and remove through existing commands. Show a clear compatibility message for an image node target. Confirm timeline placement, playback, detached preview and Inspector agree. Update the animation guide, node coverage and a sample walkthrough with a working command.
4. **Comparison.** Try a small push into the letter and a pan of the cloud layer on copies of the samples. Check framing and edge handling before replacing any example.

Keep the existing inclusive start, last sample at duration minus one, one-frame start sample and return to base outside the clip. Exclude keyframe curves, new image loaders, automatic cropping, snapping, alpha compositing and a general animation editor.

## Acceptance checks

- [x] Both CLI and desktop can create, revise, remove and reopen a clip on a transform without custom scene code.
- [x] Changing each track changes rendered pixels. Compare the start, midpoint, end, outside interval and a reverse seek between playback and CLI. Verify black and wrapped edges.
- [x] Invalid scale, wrong targets, conflicting links and overlapping writers fail before saving. Existing scenes and animation tests still pass.
- [x] Both example-based comparisons and limitations are documented in [node capabilities](../NODE_CAPABILITIES.md) and the [exploration findings](TASK-ORDER_VISUAL_SAMPLE_EXPLORATION.md#findings-and-priorities).

## Verification

Run `node --test tests/*.test.js` from the repository root. [CLI tests](../../tests/transform-cli.test.js) check failed edits leave the file intact. [Playback tests](../../tests/playback.test.js) cover timing and endpoint validation. [Editor tests](../../tests/editor.test.js) run the desktop frontend in Chromium with the real CLI and WebGL renderer and stand-ins for native dialogs and IPC.

The [animation guide](../../library/animations/README.md#pan-zoom-and-turn-a-layer) records the limits. The full 2D clip must fit in the scene. Existing rotation and grain clips retain their timing rules. The [letter push](../../sample-project/unsent-letter/README.md#try-a-flat-push) and [cloud pan](../../sample-project/last-light/README.md#pan-the-cloud) use copies so the original title reveal and six-color pixel grid remain intact.
