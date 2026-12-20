# Review and repair opacity playback and image transparency

- **ID** THREEJS-MOTION-002
- **Status** Source review complete. Repairs and regression checks planned.
- **Created** 2026-12-20
- **Priority** Fix the two playback and authoring issues before building on opacity.

## Objective

Make a fade look the same when opening a frame directly, playing a sequence, scrubbing backward or exporting. Keep transparent foregrounds usable through the supported filter chain.

## Findings from the review

The diff from `09090e4` through `f4b8baf` and `19f59fe` contains additions and modifications only. No existing node, animation, port or property was removed. Transform sampling still returns to the saved pose after its clip. The new held behavior applies to opacity. The second commit added no regression coverage for opacity or alpha. This review traced source paths without running the suite.

| Priority | Evidence and consequence | Required action |
|---|---|---|
| High | [Overlay creation](../../cli/browser/overlays.js) paints scratches once and reads flake opacity from the original props. [Drawing](../../cli/browser/render.js) caches layers and passes only time to the overlay update. Both nodes accept opacity clips. A fresh preview can differ from the same frame in a sequence. | Pass current sampled values to cached overlays. Redraw scratches only when needed and preserve seeded positions. Read current opacity on every flake draw. |
| High | The [Library](../../gui/src/catalog.js) attaches the [default delta](../../library/animations/ANM-opacity/animation.json) of −1 immediately. At opacity 0.38 the proposed endpoint is −0.62. [Validation](../../cli/timeline.js) rejects it before the user can edit the clip. Starting at zero also fails. | Offer fade in to 1 or fade out to 0. Compute the delta from the selected base before saving. Explain blocked targets and avoid offering a no-op direction. Keep explicit CLI deltas and bounds checks. |
| Medium | [Held clips](../../cli/timeline.js) reserve opacity to scene end. The [timeline](../../gui/src/timeline.js) only draws the changing interval. A later fade on the same property is rejected even after the visible bar ends. | Show the held region and identify the writer in conflicts. Provide a separate, explicit way to author an entrance, hold and exit without silently reinterpreting saved clips. |
| Medium | The [CLI walkthrough](../../cli/README.md) animates an absent `merge`. The [capability guide](../NODE_CAPABILITIES.md) describes the transform as opaque in its motion section. | Use a wired composite with a valid delta in the example. Distinguish sampled PNG alpha from black edge fill and final opaque output. |

## Workflow and ownership

Use a temporary graph with a solid background and one foreground at a time. Select the foreground or its composite, attach a fade, edit its end value, scrub, save, reopen and export. Compare against an independently opened still at each selected frame. Keep graph JSON, assets and outputs with the owning project. Keep reusable definitions, evaluation, editor controls and generic fixtures in this repository.

## Requirements and implementation phases

1. **Reproduce the failures.** Use a 12-frame scene, start 2, duration 5. For scratches use 0.38 to 0 and for flakes use 1 to 0. Compare frames 1, 2, 4, 6, 7 and 11, then seek back to 4. Check both the sampled value and the pixels. A fresh render per frame alone misses the cache bug.
2. **Repair playback and authoring.** Address the high priority findings. Check grain and exposed element opacity, including unpacking. Preserve rejection of connected, overlapping and out-of-range writes. Keep the existing one-frame start sample rule explicit. A one-frame held fade currently holds the base.
3. **Check image coverage.** Use a synthetic PNG with transparent, half-opaque and opaque patches over contrasting colors, through transform and color adjustment. Compare Normal with a mask against foreground alpha × linear mask luminance × opacity. Inspect fractional translations for edge halos. Include opaque JPEG and previous sample output as controls.
4. **Clarify timing and controls.** Display hold ownership through the last frame. Specify the entrance and exit workflow with the [typography order](TASK-ORDER_TYPOGRAPHY_EFFECTS.md). Fix invalid CLI defaults and errors in the implementation.

## Boundaries

Preserve existing linear transform timing, rotation and grain behavior. Black edge fill and wrapping are deliberate modes. Evaluate an additional transparent edge mode for moving titles. Composite output, blur and glow currently flatten alpha. General transparent export and a redesign of all filters are separate work.

## Acceptance checks

- [ ] A cached sequence, a backward seek and a fresh preview agree for both overlay types. Seeded scratch positions stay fixed.
- [ ] Starting opacity 0, 0.38 and 1 each allow a useful valid fade from the Library. A rejected edit leaves the graph intact.
- [ ] Held frames and conflicts are visible. One-frame behavior, ordinary clip restoration and linked controls are covered.
- [ ] Transparent patches reveal the correct background. Opaque images, existing samples and prior motion checks still pass.
- [ ] Record regression results and distinguish frontend coverage from native desktop checks.

## Documentation timing

Keep this pass focused on implementation and regression coverage. Defer user guides, capability prose and walkthrough corrections until behavior and controls stabilize. Continue maintaining machine-readable definitions, API metadata and error messages required by the implementation.

## Related documents

- [2D transform animation](TASK-ORDER_2D_TRANSFORM_ANIMATION.md)
- [Animation track rules](../../library/animations/README.md)
- [Transition effects](TASK-ORDER_TRANSITION_EFFECTS.md)
