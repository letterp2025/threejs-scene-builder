# Task Order: Graph Canvas Panning and Highlight Focus

- **Task ID:** THREEJS-GUI-007
- **Status:** Implemented
- **Last updated:** 2026-12-23

## Objective

Make the Scene graph canvas easier to inspect without relying on repeated zooming. Let users pan the graph by dragging empty canvas space. When a user selects a saved highlight, show only its associated entries and frame them at a useful zoom. Provide a nearby control to reveal and frame the complete graph while retaining the selected highlight as the current teaching step.

This task changes editor navigation and graph visibility only. It does not change graph structure or scene output.

## Current behavior and user need

- The editor has zoom and fit controls, but moving around the graph canvas by dragging is not available or reliable enough for comfortable exploration.
- Activating a highlight emphasizes its members while leaving the rest of the graph visible. The selected nodes can therefore occupy a small part of the available canvas.
- The user wants highlight selection to start in a close, focused view and wants an explicit way to inspect the full structure when needed.
- Moving graph nodes around is outside this task.

## User workflow

1. The user drags an empty area of the Scene graph canvas to pan around the graph.
2. The user selects a highlight from the Highlights picker. The graph view switches to **highlight focus**: entries outside the highlight are hidden, and the member entries and their internal graph connections are framed together at a readable scale.
3. The user selects **Show full graph** beside the Highlights controls. All graph entries and connections become visible and the viewport frames the complete structure. The selected highlight and its teaching text remain active so the user knows which step they are inspecting.
4. The user selects **Focus highlight** to return to the selected members-only view.
5. Selecting another highlight starts that step in highlight focus. Selecting **None** clears the highlight and restores the ordinary full-graph view.

If a highlight has one member, frame that entry clearly. If it has multiple members, frame the set together. Keep all navigation state in editor session state; do not write viewport or visibility state into `scene.graph.json`.

## Data ownership

| Data or behavior | Owner and location |
|---|---|
| Highlight membership and lesson content | Owning project's `scene.graph.json`, under `highlights` |
| Pan offset, zoom, and whether full-graph context is revealed | GUI session state only |
| Graph nodes, links, and animation targets | Owning project's `scene.graph.json` |
| Rendering and scene evaluation | Existing shared runtime; unchanged by this task |

## Requirements

- Support panning by dragging empty canvas/background space with the primary pointer.
- Keep pointer-to-canvas movement consistent at every zoom level and avoid accidental text selection while dragging. Free camera travel beyond graph layout bounds is specified in [Graph Canvas Unbounded Panning](TASK-ORDER_GRAPH_CANVAS_UNBOUNDED_PANNING.md).
- Dragging a node card or its controls must not pan the canvas or move the node. Node movement remains unsupported.
- Preserve existing zoom controls, fit behavior, graph selection, connection interaction, and inspector editing.
- Selecting a saved highlight defaults to **highlight focus**. Hide graph entries that are not members of the selected highlight and display the selected members and their internal data links and animation-target links where applicable.
- Automatically frame the selected members after highlight activation and after changing to another highlight. Choose a zoom that uses the available graph area while keeping all members visible.
- Add a clearly labeled **Show full graph** control near the Highlights picker and lesson navigation. In full-graph mode, show all graph entries and connections and fit the overall graph.
- The full-graph control must retain the active highlight, its lesson content, and its place in the sequence. It changes the graph viewport and visibility only.
- In full-graph mode, the control reads **Focus highlight** and restores the selected members-only view.
- Choosing **None** clears the active highlight and restores the normal graph view. The existing saved-highlight marker remains tied to whether the graph's `highlights` array is populated.
- Keep pan and highlight focus changes independent of scene data, node values, output, animation timing, and rendered pixels.
- Provide accessible button names and visible keyboard focus for the full-graph/focus control. Existing keyboard operation for the Highlights picker and lesson controls must continue to work.

## Boundaries

- Do not add node dragging, node repositioning, graph layout editing, or saved viewport layouts.
- Do not alter the `highlights` data contract or add project fields for temporary view state.
- Do not alter CLI behavior, graph validation, renderer behavior, output pixels, or timeline evaluation.
- Do not clear or replace the selected highlight when revealing the full graph.
- Do not add unrelated graph editing or canvas redesign work.

## Implementation phases

1. **Interaction review.** Inspect the current graph canvas coordinate model, zoom and fit behavior, pointer event handling, and highlight visibility logic. Decide how empty-canvas drag panning avoids node-card, connection, and control interactions.
2. **Canvas panning.** Implement background drag panning with zoom-correct movement and ensure node cards remain stationary and their existing interactions continue to work.
3. **Highlight focus and full-graph view.** On highlight activation, show and frame only its members. Add the reversible **Show full graph** / **Focus highlight** control beside the highlight controls, preserving the selected lesson step while switching views.
4. **Review and documentation.** Verify single-member and multi-member highlights, empty-canvas panning at multiple zoom levels, highlight changes, None, and switching between focused and full-graph views. Update the desktop editor guide and any relevant task-order implementation notes.

## Acceptance checks

- Dragging empty graph canvas pans the view at different zoom levels without changing graph data.
- Dragging a node card does not pan the graph and does not move the node.
- Existing card selection, connection selection, inspector controls, zoom, and fit actions still work.
- Selecting a one-member highlight hides unrelated entries and frames its member at a useful scale.
- Selecting a multi-member highlight hides unrelated entries and frames every member and the relevant internal connections together.
- Selecting a different highlight returns to highlight focus for the new members.
- **Show full graph** reveals and frames every graph entry and connection while preserving the selected highlight and lesson text.
- **Focus highlight** returns to the members-only view of the still-selected highlight.
- Selecting **None** restores the ordinary full-graph view and clears active lesson focus without deleting saved highlights.
- Pan, zoom, focus, and full-graph mode do not change the graph JSON, preview pixels, output, or animation timing.
- The full-graph/focus control is keyboard reachable and exposes its current action with an accessible name.

## Related documents

- [Named graph highlights and pattern guidance](TASK-ORDER_HIGHLIGHT.md)
- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Desktop editor guide](../../gui/README.md)

## Implementation result

- The initial graph canvas panned by scrolling a finite viewport surface. [Graph Canvas Unbounded Panning](TASK-ORDER_GRAPH_CANVAS_UNBOUNDED_PANNING.md) replaces that implementation with a free world camera; cards and graph connections keep their existing selection behavior.
- Selecting a highlight hides unrelated cards and connections and fits the selected members in the graph viewport. Selecting another highlight repeats this focus behavior.
- **Show full graph** reveals the complete graph and fits it while keeping the current lesson active. **Focus highlight** returns to the selected members. **None** restores the regular graph view.
- Pan position, zoom, and the current focus mode remain editor state and are not written into `scene.graph.json`.
- The desktop guide documents panning and highlight focus.
