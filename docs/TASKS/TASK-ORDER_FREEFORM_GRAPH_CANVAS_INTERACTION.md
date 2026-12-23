# Task Order: Freeform Graph Canvas Interaction

- **Task ID:** THREEJS-GUI-011
- **Status:** Planned
- **Last updated:** 2026-12-23

## Objective

Make the Scene graph a directly editable freeform canvas. Users can position nodes, connect typed ports with draggable plugs, insert a compatible Library node by dropping a connection onto empty canvas, and zoom naturally with a trackpad pinch.

Use the canvas camera and plug gestures in `D:\SOURCE_CODE\INTERNAL\PROGRAMS\program17_awareness_app` as interaction references. Reuse the design ideas only. Scene Builder keeps its own graph data, typed ports, CLI operations, and rendering model.

The graph has one freeform canvas definition in `scene.graph.json`. That definition stores node positions for the scene and composition scopes. It does not add multiple named canvases, saved layouts, or layout modes. Camera pan and zoom remain editor presentation state, separate from node positions.

## User workflow

1. Open a scene. Nodes appear at their saved freeform positions. A legacy graph without positions receives a deterministic initial layout that can then be edited.
2. Drag a node card to arrange the graph. Drag empty canvas to pan. Pan can move across positive and negative X/Y space without changing node positions.
3. Use the mouse wheel or pinch on a trackpad to zoom around the pointer. Each gesture has its own zoom sensitivity.
4. Drag an output plug onto a compatible input plug to connect the nodes.
5. Drag an output plug to empty canvas. The editor holds the drop position, opens the Library tab, and focuses Library search.
6. Search and choose a compatible node. The new node appears at the captured canvas position, connects to the dragged output, and becomes selected. If more than one input is compatible, the user chooses the input before the connection is committed.
7. Select an existing connection and remove that exact connection from its visible endpoint control. The port remains available for a new connection.
8. Open a composition to edit its nodes at composition-local positions. Collapse it to the single composition node at its position in the containing scope.

## Data ownership

| Data or behavior | Owner and location |
|---|---|
| Node, link, composition, and freeform node-position data | Owning project's `scene.graph.json` |
| Reusable node, element, and animation definitions and port types | Shared Scene Builder library |
| Mouse/trackpad camera pan, zoom, and current view | Editor presentation state |
| Graph rendering and port validation | Scene Builder GUI and CLI/runtime |
| Project manifests, previews, and renders | Owning video-project workflow |

Use one top-level canvas definition. The position map is scoped so scene nodes and composition members can occupy their own graph space without creating multiple canvas documents:

```json
{
  "canvas": {
    "layout": "freeform",
    "positions": {
      "scene": {
        "backplate": { "x": 120, "y": 80 }
      },
      "buildCardA": {
        "letterA": { "x": 80, "y": 100 },
        "cardA": { "x": 420, "y": 100 }
      }
    }
  }
}
```

`scene` is the root scope. A composition ID names the position scope for its direct members. A nested composition node's position belongs to its parent scope; its contents belong to its own scope. Positions are expressed in graph world coordinates. The graph camera is not stored here.

## Requirements

### Freeform node positions

- Add one top-level `canvas` object with `layout: "freeform"` and a scoped position map. Do not add multiple canvas definitions, saved canvas views, or alternate layout modes in this task.
- Position every graph node in its owning scope. Moving a card updates only that node's position and does not rearrange unrelated nodes.
- Preserve positions through save, reload, project migration, composition open/close, and graph edits.
- Place a Library insertion at the captured output-plug drop point. Do not use the current viewport's possibly changed screen coordinates after opening the side panel.
- Place a direct Library insertion without a cable at the visible graph center or a clear offset from the selected node. Do not silently re-layout existing nodes.
- Keep background panning independent from card dragging. Starting on a node or plug must not start a canvas pan.
- Keep positions out of scene evaluation, preview pixels, playback timing, and export output.
- For legacy graphs without `canvas`, seed positions deterministically from the current automatic graph layout. Keep the graph's rendered result unchanged and write the initialized canvas data on the next normal graph save.
- Validate finite coordinates, known node IDs, one owning scope per node, and composition membership. Reject invalid position data without partially writing a graph.

### Typed connection plugs

- Render interactive output plugs and input plugs on compatible graph ports. Show port names/types clearly enough to identify the intended connection.
- Dragging an output plug to a compatible input creates a typed connection. Use the existing compatibility, cycle, ownership, and single-writer validation rules.
- Dragging to an incompatible input gives clear feedback and leaves the graph unchanged.
- Draw a temporary cable during a plug drag. Cancel on Escape, pointer cancellation, or an invalid drop without writing graph changes.
- Make exposed composition inputs and outputs interactive typed plugs. In an open composition, show which inner endpoint each exposed plug maps to. In a collapsed view, retain the same external connections on the composition node.
- Selecting an existing wire exposes a remove control at its endpoint. Removing it deletes only that connection and leaves the plugs available.
- Keep Inspector connection controls as an accessible alternative to pointer gestures.
- Reuse the awareness app's pointer capture, live wire, endpoint targeting, and exact-link removal patterns where they fit. Do not copy its Group association data model.

### Drag-to-Library insertion

- Dropping an output plug on empty canvas enters an insertion state that retains the source endpoint, source type, drop world position, and current composition scope.
- Switch to the Library tab and place keyboard focus in its search input. Keep the insertion point and graph state intact if switching panels resizes the workspace.
- Search only offers entries that have at least one input compatible with the dragged output and are valid in the current graph scope.
- After choosing an entry, insert it at the captured world position and connect the dragged source to the chosen compatible input. If multiple inputs match, present an input choice before committing.
- Select the inserted node and show its Inspector after insertion. Retain Library search text for additional node searches when appropriate.
- Escape or cancel returns to the graph without adding a node or connection. An asset prompt cancellation has the same no-partial-change behavior.
- Preserve existing Library search and insertion behavior when no connection drag is active, while assigning a freeform position to every inserted node.

### Trackpad pinch and navigation

- Handle trackpad pinch explicitly through the browser/WebView pinch wheel signal, including Ctrl-modified wheel events where emitted by the platform.
- Keep the world point beneath the pointer stable while zooming.
- Keep mouse-wheel zoom and trackpad pinch sensitivity independent. Add a trackpad pinch sensitivity control alongside the existing zoom settings.
- Keep zoom buttons, keyboard zoom, Fit, highlight focus, full-graph framing, and unbounded two-axis background panning working with the freeform layout.
- Support pointer cancellation cleanly and avoid interpreting node drags, plug drags, text inputs, or toolbar interaction as canvas pan or zoom.

## Boundaries

- This task establishes one freeform canvas definition per scene graph. Do not add a canvas chooser, saved alternate canvases, or multiple layout modes.
- Persist node positions in the owning project's `scene.graph.json`. Do not create project-specific scripts or HTML files.
- The graph camera remains editor presentation state and does not modify `scene.graph.json`.
- Allow node dragging and positioning as part of the freeform canvas. This supersedes the no-node-drag and no-manual-position boundary in [Graph Canvas Unbounded Panning](TASK-ORDER_GRAPH_CANVAS_UNBOUNDED_PANNING.md). Keep its unbounded pan and pointer-anchored zoom behavior.
- Do not change node evaluation semantics, library entry implementations, animation timing, output pixels, or project ownership.
- Do not use highlights as composition membership or canvas-position data.
- Keep painting and animation-library expansion deferred.
- Do not add arbitrary scripting, a minimap, collaborative editing, or automatic graph-layout modes.

## Implementation phases

| Phase | Deliverable | Difficulty out of 5 |
|---|---|---:|
| 1. Canvas data contract and compatibility | Add the single freeform canvas definition, scoped position validation, legacy initialization, and CLI graph operations. | 4 |
| 2. Freeform rendering and movement | Render saved positions, drag nodes without panning, persist moves, and keep composition scopes stable. | 4 |
| 3. Typed port interactions | Add interactive port plugs, direct compatible connections, visible wire removal, and composition boundary plugs. | 5 |
| 4. Library insertion from a plug | Capture drop world position, open and focus Library search, filter compatible entries, and insert/connect atomically. | 5 |
| 5. Trackpad and regression review | Implement explicit pinch zoom, keep camera controls consistent, and verify save/reload, migration, composition, and output behavior. | 4 |

## Acceptance checks

- [ ] One `canvas` object stores `layout: "freeform"` and position maps for the root scene and composition scopes. No second canvas document or layout mode is introduced.
- [ ] Dragging a node changes its saved position without moving unrelated nodes. Reloading restores the same positions.
- [ ] Dragging empty background pans in all directions through negative and positive graph space without moving nodes or changing graph JSON positions.
- [ ] Opening and collapsing nested compositions restores each node to its saved position in the correct scope.
- [ ] Opening a legacy graph without canvas positions gives a deterministic, readable initial layout and preserves rendered output.
- [ ] Dragging an output plug to a compatible input creates a valid connection. Incompatible drops, cycles, and invalid ownership are rejected with no partial writes.
- [ ] Selecting and removing one wire removes only that connection and leaves its ports available.
- [ ] Dragging an output plug to empty canvas opens and focuses Library search while retaining its world drop position and composition scope.
- [ ] Choosing a compatible Library entry inserts it at the captured position, connects it to the selected compatible input, and selects it for inspection.
- [ ] Multiple compatible inputs prompt for a destination input; no-compatible-input entries are not offered.
- [ ] Cancelling search, insertion, asset selection, or a pointer gesture leaves the graph unchanged.
- [ ] Trackpad pinch zoom is pointer-anchored and uses its own sensitivity from mouse-wheel zoom.
- [ ] Mouse-wheel zoom, zoom buttons, keyboard zoom, Fit, highlight focus, full-graph framing, and unbounded pan remain repeatable.
- [ ] Graph positions and connections persist through CLI validation and save/reload without changing preview, playback, or exported pixels.
- [ ] Automated coverage exercises position validation/migration, node movement persistence, typed connect/disconnect, insertion cancellation and commit, and composition-scoped positions.

## Related documents

- [First-class composition nodes](TASK-ORDER_FIRST_CLASS_COMPOSITION_NODES.md)
- [Graph canvas unbounded panning](TASK-ORDER_GRAPH_CANVAS_UNBOUNDED_PANNING.md)
- [Graph canvas panning and highlight focus](TASK-ORDER_GRAPH_CANVAS_PANNING_AND_HIGHLIGHT_FOCUS.md)
- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Desktop editor guide](../../gui/README.md)
