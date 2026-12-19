# Task Order: Scene Graph Node Visuals

- **Task ID:** THREEJS-GUI-002
- **Status:** Implemented; desktop visual review pending
- **Last updated:** 2026-12-19

## Implementation record

The graph view now uses compact rectangular cards, a stable link-derived column layout, SVG directional data connections, and dashed animation-to-target connections. Cards identify their kind, definition, connected ports, output state, and animation target. Hovering, focusing, or selecting a connection highlights it and its endpoints. The graph toolbar provides pointer-centered mouse-wheel zoom from 5% to 250%, zoom buttons, **Fit**, and graph-only focus mode. Zoom and layout remain GUI state and do not modify graph JSON.

JavaScript syntax checks passed for the GUI modules. `cargo check --locked --offline --manifest-path gui/src-tauri/Cargo.toml` passed. Manual desktop interaction and visual review remain pending.

## Objective

Make the Tauri editor's scene graph easier to scan and understand by improving the node cards and showing graph relationships clearly. The supplied canvas reference uses a role label, name, and relationship count to summarize each group. Its curved SVG links have clear direction and become more prominent on hover or selection. Adapt that hierarchy and interaction feedback to the scene graph. Use compact square-corner or lightly rounded rectangular cards sized for node and port details.

This work is a GUI presentation task. Keep the existing graph JSON, CLI behavior, renderer, node catalog, animation semantics, and scene output unchanged.

## Original behavior

- `gui/src/graph.js` renders graph nodes and animation instances into one horizontal strip.
- Cards show the instance ID, reusable definition ID, incoming connection text, animation target text, and an output label when applicable.
- `gui/src/style.css` gives cards a dark panel background and a colored top edge by entry kind. Selected cards receive an outline.
- Graph links are listed as text on destination cards. They are not drawn as paths between cards.
- Animation timing is shown in the separate timeline pane. The selected card drives the existing inspector.
- The graph has no pointer-wheel zoom or graph-only expanded view.

## Design direction

- Use compact rectangular cards with square or modestly rounded corners. Keep the full graph visible and readable at overview scale.
- Give each card a clear hierarchy: a readable display name, its entry kind or stable definition ID, and concise connection or target details. Keep long IDs and descriptions from dominating the card.
- Preserve the existing kind colors for elements, atomic nodes, and animations. Apply them consistently to a small accent, kind marker, and interaction states.
- Distinguish selected, focused, output, and animation-target states without relying on color alone. Keep the selected node easy to locate while its inspector is open.
- Draw data links behind the cards with curved, directional paths that meet the relevant node edges or ports. Use a subtle default appearance and make a hovered, focused, or selected connection and its endpoints easier to follow.
- Show port names where they help identify a connection. Keep secondary detail available on hover, focus, or selection when always-visible labels would clutter the canvas.
- Show an animation's target relationship clearly while retaining the timeline as its timing editor. If animation links use a different line treatment, make the distinction legible and consistent.
- Keep the output node unmistakable and preserve the current selection and inspector workflow.
- Add a visible control in the Scene graph header that expands the graph canvas across the editor content area. Keep the application header available, and provide a clear way back to the normal layout.
- Let the mouse wheel zoom the graph while the pointer is over its canvas. Zoom toward the pointer location so the content under the cursor stays anchored. Include an accessible zoom reset or fit control.
- Preserve graph selection and viewport state when entering or leaving graph-only focus mode. Keep zoom and focus interactions scoped to the graph canvas.
- Use a stable client-side layout derived from graph structure for the initial pass. Do not add layout coordinates to scene graph JSON as part of this visual task. Treat manual positioning or persisted layouts as a separate decision.
- Keep the graph canvas and node/connection rendering in dedicated GUI component files. `app.js` remains responsible for application state and coordination.

## User workflow

1. Open or create a scene as before.
2. Read the graph at a glance, identifying elements, nodes, animations, the output, and their relationships.
3. Select a card to inspect and edit it using the existing inspector.
4. Follow a connection from its source to destination, with hover, keyboard focus, or selection helping disambiguate dense areas.
5. Select an animation instance in the graph or timeline and see which scene node it targets.

## Data ownership

- The project-owned graph JSON remains the source of scene structure and values.
- `graph.links` remains the source for typed data connections.
- Animation instances continue to use their existing `target`, start, and duration fields.
- The GUI derives visual layout from the graph. This task must not write presentation coordinates or canvas state into the graph file.
- The Three.js Scene Builder repository owns these GUI changes. VPS continues to own production graph files and video-project workflow integration.

## Requirements

- Fit compact rectangular cards and visible relationships into the existing graph pane without obscuring the preview, inspector, or timeline.
- In graph-only focus mode, allow the graph canvas to use the available editor content area while keeping application-level controls accessible.
- Wheel zoom works only while the pointer is over the graph canvas, follows the pointer location, and has a usable reset or fit action.
- The graph-only view can be entered from the Scene graph header and exited with its restore control or Escape. Returning restores the normal panel arrangement and graph selection.
- Map every rendered connection to its actual source and destination ports. Respect direction and keep paths attached when the graph layout changes.
- Make links understandable in graphs containing several elements, processing nodes, and animations.
- Preserve click selection, inspector editing, output selection indicators, and animation timeline selection.
- Support keyboard focus and visible focus styling. Provide accessible names for node cards and connections.
- Handle narrow windows, long node names, and dense graphs without text spilling out or cards becoming unreadable.
- Do not add a new graph schema, scene-specific source files, a GUI-only catalog, or a rendering dependency for decorative effects.

## Boundaries

- Do not change CLI graph commands, validation rules, graph serialization, or render output.
- Do not add node creation, deletion, reconnection, manual canvas editing, grouping, or layout persistence unless separately scoped.
- Do not redesign the preview, inspector, library browser, or timeline beyond the small layout adjustments needed to give the graph pane useful space.
- Do not copy source code from the supplied reference project. Reuse its visual principles: compact information hierarchy, clear node roles, and subtle curved connections that become prominent during interaction.

## Implementation phases

1. **Visual specification:** define card hierarchy, kind markers, output and selection states, connection appearance, and animation-target treatment. Review a small graph and a graph with several connected entries.
2. **Graph canvas and card layout:** replace the linear card strip with a stable graph layout and compact rectangular cards. Keep graph and timeline data separate in the UI.
3. **Connection rendering:** draw data links behind cards, anchor them to the correct ports, and support hover, focus, and selection feedback. Show animation targets clearly without implying they are ordinary data ports.
4. **Graph navigation and focus mode:** add pointer-centered wheel zoom, a fit/reset action, and a graph-only expanded view with a clear restore path.
5. **Responsive and accessible refinement:** check long labels, dense layouts, keyboard navigation, focus visibility, contrast, and small window sizes.
6. **Review and documentation:** compare the finished graph view with the accepted design direction, verify existing editor workflows, and update the GUI guide with the graph navigation and visual conventions.

## Acceptance checks

- Scene graph entries display as compact rectangular cards with clear identity and kind. Circular cards are not the default.
- Elements, atomic nodes, and animations remain distinguishable at a glance.
- The selected node and output node have clear visual states, and selecting a node continues to populate the existing inspector.
- Every `graph.links` connection is drawn from the actual source port to the actual destination port with its direction apparent.
- Hovering, focusing, or selecting a connection helps trace it without obscuring other graph content.
- Mouse-wheel zoom works when the pointer is over the graph and keeps its point of focus stable.
- The Scene graph header has a control to expand only the graph view. Escape or the restore control returns to the prior editor layout.
- Animation cards identify their target while timeline selection and timing controls continue to work.
- The preview and inspector remain usable alongside the graph canvas.
- The task adds no changes to scene graph JSON, CLI semantics, library definitions, or rendered pixels.
- The view remains readable with long names, multiple connections, and a narrow editor window.

## Open decisions

- Should source and destination port labels always be visible, or appear only on hover, focus, or selection? Start with labels on interaction unless a small example shows that persistent labels remain uncluttered.
- Should animation-to-target relationships use dashed paths or a compact target badge plus a separate line? Choose a treatment that cannot be mistaken for a typed data link.
- If users later need to manually rearrange cards, should positions live in a separate GUI layout file or in optional graph metadata? Keep this outside the current scope.
- What graph layout gives the clearest result for fan-in, fan-out, and animation targets? Evaluate a few representative graphs before settling the layout.
- Review the 5% to 250% zoom range against larger real-world scene graphs and adjust if needed.

## Related documents

- [Desktop editor guide](../../gui/README.md)
- [CLI and graph format](../../cli/README.md)
- [Original Three.js CLI task order](TASK-ORDER_THREEJS_CLI.md)
