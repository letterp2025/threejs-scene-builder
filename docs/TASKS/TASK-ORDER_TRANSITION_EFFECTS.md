# Add timed transitions between two layers

- **ID** THREEJS-MOTION-003
- **Status** Planned
- **Created** 2026-12-20
- **Priority** Second feature project after [typography](TASK-ORDER_TYPOGRAPHY_EFFECTS.md)

## Objective

Let an author change from scene A to scene B while an independent title or subject stays visible. Make it easy to compare a short dissolve, a wipe and a push at the same edit point without rebuilding either scene.

## What to take from DaVinci Resolve

| Reference | Scene Builder decision |
|---|---|
| The [Resolve Edit page](https://www.blackmagicdesign.com/products/davinciresolve/edit) describes choosing transitions from the Effects Library and changing duration from the timeline or Inspector. | Offer a searchable transition entry, a visible timing bar and exact frame fields. Allow changing the effect while retaining the inputs and timing. |
| The [Beginner’s Guide to DaVinci Resolve 20, lesson on transitions](https://documents.blackmagicdesign.com/UserManuals/DaVinci-Resolve-20-Beginners-Guide.pdf?_v=1757574010000#page=140) illustrates alignment around an edit, easing and Blur Dissolve strength. | Let authors align the interval to a chosen frame and adjust easing. Show only controls that apply to the selected effect. Evaluate blur after simpler transitions work. |

Resolve edits clips with available media on either side of a cut. Scene Builder evaluates connected layers at the same scene frame. Use explicit graph timing and bounds. No media trimming or clip handles are required.

## Workflow and data ownership

1. Connect outgoing and incoming layers to proposed `NODE-transition` inputs `from` and `to`. Route its output to the background of a composite. Keep the persistent title or subject on that composite's foreground.
2. Choose an effect and adjust its static progress for inspection. Attach `ANM-transition` for playback. Set start and duration or choose an edit frame and alignment. Scrub and switch the effect without disconnecting either source.
3. Save the graph, reopen, and export an inclusive frame range. Keep scene choices, timing, media and renders with their owning project. Store one canonical definition per entry in the shared library and use the same sampler and shader in CLI and desktop. Keep graph JSON as the only editable scene source.

## Requirements and implementation phases

### 1. Establish the baseline

Use Normal `NODE-composite` with incoming opacity 0 and `ANM-opacity` adding 1 as the crossfade reference for opaque scenes. Compare 6, 12 and 25 frames at 25 fps on two high-contrast backgrounds. Long fades naturally show both scenes. Choose a wipe or cut when overlapping details are distracting. The existing [Dissolve blend mode](../../cli/browser/blend.js) selects pixels by a threshold and should retain that behavior.

### 2. Implement the first effects

| Effect | Midpoint behavior | Controls |
|---|---|---|
| Cross dissolve | Both scenes contribute equally with linear easing | Reuse Normal interpolation in linear light |
| Wipe | A moving boundary reveals B while both images stay fixed | Left, right, up, down and feather in output pixels |
| Push | A moves offscreen as B fills the vacated area | Direction, shared displacement and no exposed border |
| Slide over | B travels over a stationary A | Direction and optional edge softness |
| Dip to color | A fades to a solid color, then the color fades to B | Color with black and white presets |

Start with the cross dissolve and wipe. Add push and slide together to share coordinate calculations. Add dip to color next. Evaluate iris, mask-driven reveal, zoom and blur dissolve as follow-ups using rendered examples and frame costs. Keep a hard cut available as a one-frame switch.

### 3. Define timing and rendering

- Require both layer inputs for a finished transition. Output one layer. Initially target complete opaque scenes. Define how transparent inputs are flattened over a chosen background and preserve existing alpha behavior outside the node.
- Expose progress in [0, 1]. The animation owns that property while attached. Reject a connected progress writer or a second conflicting clip before saving. Use an explicit absolute progress track so prior saved opacity behavior stays intact.
- For start S and duration D greater than one, use A before and at S, then B at S + D − 1 and thereafter. A one-frame switch uses B at S. Derive progress from the absolute frame and offer linear, ease-in, ease-out and ease-in-out. Guarantee exact endpoints even with feathering.
- Treat the edit frame as the first frame of the incoming shot. Start alignment uses that frame, center alignment subtracts floor(D / 2), and end alignment ends immediately before that frame. Store resolved start and duration once. Reject out-of-scene intervals and show the allowed range.
- Register the implementation in the catalog and wire both inputs through graph traversal, layer loading, caching and rendering. Refresh sampled progress on every draw. Preserve the source animation clocks when seeking. Avoid sampling the hidden branch at exact endpoints where practical.

### 4. Integrate and refine controls

Expose valid controls in the Library and Inspector. Show interval and held result on the timeline. Start with frame fields and add edge dragging with the same validation. Keep the graph properties and catalog metadata sufficient for editor and CLI authoring.

## Boundaries

Exclude a full video editor, optical flow, audio crossfades, third-party plug-ins and custom per-scene code. Preserve current blend modes, graph versions and existing opacity and transform timing.

## Acceptance checks

- [ ] Switching effects preserves both inputs, duration and the independent foreground. Removing the clip restores manual progress.
- [ ] A 5-frame linear transition starting at 10 shows A at 9 and 10, the midpoint at 12 and B at 14 and 15. A one-frame cut shows B at 10. Verify odd and even alignment and reverse seeks.
- [ ] Wipes have no residual edge at endpoints. Push has no gap or wrap. Slide leaves A fixed. A symmetric dip reaches the chosen color at its exact midpoint.
- [ ] Invalid inputs, cycles, timing, directions, feather values and multiple writers fail before saving. Existing opacity graphs and the pixel Dissolve mode remain compatible.
- [ ] Compare CLI stills, continuous export, desktop playback and reopened graphs at two aspect ratios. Record effect cost and remaining limits for the later documentation pass.

## Documentation timing

Keep this pass focused on reusable transition code, editor controls and regression coverage. Defer user guides, capability tables, walkthroughs and effect comparison prose until the behavior and controls stabilize. Machine-readable manifests and metadata required for catalog, validation, Inspector and CLI behavior remain implementation deliverables.

## Related documents

- [Opacity and alpha review](TASK-ORDER_OPACITY_AND_ALPHA_REVIEW.md)
- [2D transform timing](TASK-ORDER_2D_TRANSFORM_ANIMATION.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
