# Build typography and animated title effects

- **ID** THREEJS-TYPE-001
- **Status** Planned
- **Created** 2026-12-20
- **Priority** First feature project. Start layout and transparent text while the opacity repairs proceed.

## Objective and reference

Build an editable two-line italic title that can sit over a moving scene, reveal one word at a time, remain readable and exit cleanly. Reuse the same controls for captions, lower thirds and chapter headings.

The current [NODE-text](../../library/nodes/NODE-text/node.json) draws a centered single line on black using three generic font families and two weights. [Canvas rendering](../../cli/browser/overlays.js) draws once. Screen blending hides black but also loses dark lettering. [String validation](../../cli/catalog.js) rejects line breaks.

Blackmagic describes typography, shading and motion by block, line, word and character in [Fusion Text+](https://www.blackmagicdesign.com/products/davinciresolve/fusion). Use those as the three authoring steps. The names below are proposed Scene Builder entries.

## Workflow and ownership

Add a title, type in a multiline Inspector field, choose a font and layout, then connect its layer to a Normal composite. Apply a treatment, attach one reveal clip and adjust its timing in the timeline. Preview on light and dark backgrounds. Save, reopen and export using the same graph in the CLI and editor.

Store copy, layout, styling, font references and timing in the owning project's graph JSON. Keep fonts and renders with that project. The builder owns one shared layout and rendering implementation, reusable library entries and generic examples. VPS owns its project manifests.

## Requirements and implementation phases

| Phase | Deliverable | What the author can do |
|---|---|---|
| 1 | Extend `NODE-text` compatibly | Choose transparent or legacy black background, regular or italic style, weight, size, color, alignment, anchor, tracking, line height, explicit line breaks and optional wrap width. |
| 2 | Title styling | Combine a fill, adjustable outline, soft offset shadow and padded backing box. Provide an optional gradient fill. Preserve transparent space around the lettering. |
| 3 | `ANM-text-reveal` | Select block, line, word or grapheme. Choose type-on, fade, rise or a directional reveal. Set start, duration, order, stagger and easing. Keep the completed layout stable during the reveal. |
| 4 | Reusable title treatments | Build editable chapter title, quotation, lower third and highlighted phrase examples. Promote repeated combinations to `ELM` entries after authoring them from shared controls. |

### Layout and styling

- Version the extension and supply legacy defaults during graph upgrade. Preserve the old centered baseline, single-line metrics and black plate for existing graphs. Offer a transparent starting configuration for new titles. Share defaults between CLI and editor.
- Scope multiline validation to opted-in text fields. Normalize line endings and preserve intentional blank lines. Keep the existing length limit initially and reject empty copy and invalid numbers. Use output pixels for size, offsets, tracking, wrap width, outlines and shadows. Use a positive line-height multiplier. Zero wrap width means explicit breaks only.
- Support the generic families first. Add project-relative local font files with the same path checks and delivery to both render paths. Wait for fonts before measuring. Report missing fonts explicitly. Record the font used when comparing output across machines.
- Measure the complete text before revealing units. Include italic overhang, descenders, outlines and shadow extents. Show overflow in the Inspector. Keep controls for common settings visible and group detailed styling separately.
- Render the text canvas with alpha through the shared layer path. Check the [transform edges](../../cli/browser/filters.js) when sliding a title offscreen. Provide transparent padding outside the frame without changing old black and wrap modes.

### Motion

- Keep text and layout available until the reveal is evaluated. A flattened image cannot supply word boundaries. Segment graphemes without splitting combining marks or emoji. Preserve spacing and shaping in the finished title.
- Drive a normalized reveal value from absolute frame time. The first sample is hidden and the last is complete for an entrance of at least two frames. Reverse these for an exit. Fit all staggered units within the requested duration. Reject impossible timing with a useful message.
- Provide a single entrance, hold and optional exit envelope with one writer. Keep existing held opacity clips compatible. Refresh cached text when animated values change and reuse measured layout while the text and font are unchanged.
- Keep whole-title pan, zoom and rotation on `NODE-transform`. Expose a named effect as a separate node only when it operates on reusable inputs. Start with one text layout implementation.

## Boundaries

Defer extruded 3D type, paths, arbitrary rich text markup, online font downloads, automatic transcription and a general curve editor. Keep generated examples free of project material. No per-scene scripts.

## Acceptance checks

- [ ] An existing title graph reopens with the same appearance. A new dark italic title composites over a bright background in Normal without a black rectangle.
- [ ] Explicit breaks, wrap, anchors, alignment, tracking, leading and effects survive CLI and Inspector edits, save and reopen. A missing project font gives an actionable error.
- [ ] A two-line word reveal has stable line breaks and a fixed anchor. Accented characters and emoji stay intact. An exit leaves the background visible.
- [ ] Check the first, middle, last and held frames, backward seeks, a repeated export and an edit after playback. Compare CLI output and desktop preview with the same loaded font.
- [ ] Reusable title treatments are available through the library with stable graph properties and limits.

## Documentation timing

Keep this pass focused on code, graph schema, editor controls and regression coverage. Defer user guides, capability tables, walkthroughs and example prose until the APIs and visual behavior are stable. Machine-readable manifests and metadata required for catalog, validation, Inspector and CLI behavior remain implementation deliverables.

## Related documents

- [Opacity and alpha review](TASK-ORDER_OPACITY_AND_ALPHA_REVIEW.md)
- [Fusion catalog and priorities](../STUDY/FUSION_NODE_CATALOG_AND_FOCUS.md)
- [Transition effects](TASK-ORDER_TRANSITION_EFFECTS.md)
