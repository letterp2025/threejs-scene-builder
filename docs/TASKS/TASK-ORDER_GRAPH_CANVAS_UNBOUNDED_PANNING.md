# Task Order: Graph Canvas Unbounded Panning

- **Task ID:** THREEJS-GUI-008
- **Status:** Implemented
- **Last updated:** 2026-12-23

## Objective

Make the Scene graph canvas feel like a navigable workspace. Let the user pan in every direction across the graph world, including through negative X and Y coordinates, without hitting the current top or left edge of the laid-out graph. Keep graph cards and their automatic layout fixed while the camera moves.

Use the canvas interaction in `D:\SOURCE_CODE\INTERNAL\PROGRAMS\program17_awareness_app\src\features\canvas\CanvasCamera.js` as the reference. It represents the visible area with a world-space camera position and zoom, converts between screen and world coordinates, and pans without constraining the camera to the content's top-left origin. Recreate the useful interaction in this repository's graph editor; do not introduce a dependency on the Awareness app.

## Current behavior and user need

- The graph viewport scrolls over a finite surface sized from the current graph layout. Its scroll origin cannot move before the surface's top or left edge.
- Dragging the canvas therefore feels bounded by the automatically laid-out graph, even when the user wants to navigate into empty space beyond its current edges.
- The user expects to move naturally in all X/Y directions. Negative space means the view can move past the graph layout origin; cards remain fixed and their positions are not edited.

## User workflow

1. The user opens the Scene graph and drags empty canvas in any direction.
2. The graph moves with the pointer, including when the pan crosses the current layout's left or top edge. The canvas grid remains continuous in empty space.
3. The user zooms around the pointer without the point under the pointer drifting.
4. The user selects a highlight or uses **Fit** / **Show full graph**. Existing focus and fit actions frame their target as before. The user can pan freely again from that view.

## Data ownership

| Data or behavior | Owner and location |
|---|---|
| Node and connection layout | GUI-derived layout from the owning project's `scene.graph.json` |
| Graph camera position and zoom | GUI presentation state |
| Highlight membership and lesson content | Owning project's `scene.graph.json`, under `highlights` |
| Scene graph and rendered output | Existing graph/runtime data and behavior; unchanged by this task |

Pan and zoom must not write camera coordinates, node positions, or viewport bounds into `scene.graph.json`.

## Requirements

- Replace finite scroll-edge dependence with a camera or equivalent viewport model that can represent positions before and after the graph layout on both axes.
- Allow background panning to continue through the current layout origin into negative world X and Y, and beyond the graph's right and bottom edges, without a visible hard stop during normal use.
- Keep movement proportional to pointer movement at every zoom level. A drag to the right or down moves the graph with the pointer.
- Keep the graph grid visible and continuous throughout empty panned space, without exposing an element boundary or blank strip at the current layout edges.
- Preserve pointer-anchored wheel zoom and existing zoom controls. Zooming must maintain the same world point beneath the pointer.
- Keep cards, links, ports, and selection in their existing positions relative to one another while the camera pans and zooms.
- A drag beginning on an empty canvas area pans the view. Interactions beginning on cards, card controls, ports, links, or toolbar controls retain their current behavior and do not move cards.
- Keep highlight selection, highlight auto-framing, full-graph framing, and **Fit** behavior compatible with a freely movable camera. These actions may intentionally reposition the camera to frame their target.
- Keep camera state out of scene data and preserve the editor's existing viewport/session restoration behavior where applicable.
- Keep keyboard zoom and fit actions working and expose no inaccessible drag-only requirement for existing graph interactions.

## Boundaries

- Do not implement node dragging, manual node positioning, graph layout editing, or saved node coordinates.
- Do not change graph JSON schema, highlight schema, graph validation, scene evaluation, rendered output, or timeline behavior.
- Do not add a dependency or shared runtime module from the Awareness app. Use it as a design and behavior reference only.
- Do not add unrelated graph editing, canvas decoration, minimap, or graph redesign work.
- This task supersedes the earlier bounded-panning requirement in [Graph Canvas Panning and Highlight Focus](TASK-ORDER_GRAPH_CANVAS_PANNING_AND_HIGHLIGHT_FOCUS.md), specifically its instruction to keep the viewport within the existing graph canvas bounds. The rest of that task's panning, zoom, and highlight behavior remains in effect.

## Implementation phases

1. **Camera model review.** Inspect the current graph surface sizing, offset, scroll, pointer-pan, wheel-zoom, fit, resize, and highlight-focus logic. Compare the interaction model with the Awareness app camera reference. Choose a graph-local world-to-screen transform that allows camera X/Y to pass through zero without requiring a giant DOM surface.
2. **Free camera movement.** Implement unbounded-feeling two-axis background panning and pointer-anchored zoom. Keep the grid continuous and preserve card, connection, selection, and inspector interactions.
3. **Fit and highlight integration.** Update **Fit**, saved highlight framing, and full-graph framing to position the camera in the new coordinate model. Verify viewport resize and state restoration retain the intended view.
4. **Regression review.** Check all four pan directions across the layout origin and edges, zoom at multiple scales, card/edge interactions, highlight switching, full graph, fit, and JSON immutability. Update the editor guide and this task order with the implementation result.

## Acceptance checks

- Dragging empty canvas can move the camera in all four directions across the current graph layout's left and top origin and past its right and bottom edges.
- Panning does not stop at a finite surface boundary or reveal a canvas edge; the grid remains continuous in all reachable empty space.
- Pointer movement produces consistent camera movement at multiple zoom levels, with graph content moving in the same direction as the pointer.
- Wheel zoom keeps the world point under the pointer stable.
- Cards and links preserve their relative positions through pan and zoom. Dragging a card or its controls neither pans the camera nor moves the card.
- Selecting a highlight, showing the full graph, and using **Fit** frame the expected content in the new camera model and remain repeatable after free panning.
- Resize and editor viewport restoration do not snap a freely panned camera back to the top-left.
- Panning and zooming do not modify `scene.graph.json`, graph content, animation timing, or output pixels.

## Implementation result

- Replaced scroll-bounded movement with a graph-local world camera whose X/Y origin moves freely through negative and positive coordinates.
- The graph follows the pointer in all directions. The dot grid tracks the camera without exposing a surface edge, and pointer-wheel zoom preserves the world point under the pointer.
- Fit, highlight focus, full-graph view, resize restoration, and card interactions use the same camera transform. Cards and graph JSON remain unchanged by navigation.
- Updated the [desktop editor guide](../../gui/README.md) to describe free two-axis panning.
- Regression verification: `node --test tests/editor.test.js` passed 16/16 tests.

## Deferred review follow-ups

The following concerns came up during post-implementation review. They have not been reproduced as defects and are deferred for a later review.

- **Zoom during an active pan.** Check whether changing zoom while the primary pointer is held can make the next pan movement jump because the pan gesture retains its starting camera position.
- **Keyboard focus on offscreen graph cards.** Check whether moving keyboard focus to an offscreen card causes unexpected programmatic scrolling inside the graph viewport.

## Related documents

- [Graph Canvas Panning and Highlight Focus](TASK-ORDER_GRAPH_CANVAS_PANNING_AND_HIGHLIGHT_FOCUS.md)
- [Named graph highlights and pattern guidance](TASK-ORDER_HIGHLIGHT.md)
- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Desktop editor guide](../../gui/README.md)
