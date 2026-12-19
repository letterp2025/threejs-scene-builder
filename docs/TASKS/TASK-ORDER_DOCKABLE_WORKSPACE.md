# Task order · Resizable and detachable workspace panels

**THREEJS-GUI-005** · 2026-12-19 · Implemented · Physical multi-monitor checks pending

## Implementation record

- [Layout calculations](../../gui/src/layout.js) and [workspace controls](../../gui/src/workspace.js) keep one split tree with three leaves. A detached leaf keeps its place while the adjacent panel fills the gap. The main webview stores versioned preferences in local storage under `scene-builder.workspace.v1`.
- The [editor session](../../gui/src/session.js) owns graph changes, playback plans and file dialogs. [Detached views](../../gui/src/detached.js) communicate over a [separate channel per window](../../gui/src/panel-window.js). The visible Preview handles capture. [Tauri](../../gui/src-tauri/src/panels.rs) creates hidden windows until ready, restores bounds and routes native close requests back to the workspace.
- Use the [editor guide](../../gui/README.md#arrange-your-workspace) for gestures and keyboard controls. The [layout tests](../../tests/layout.test.js) and [editor tests](../../tests/editor.test.js) exercise split geometry and interaction with temporary scenes. The browser harness uses separate pages for panels and substitutes native dialogs and IPC.
- On Windows, all three groups opened as native windows. Observed selection across windows, unsaved Project fields surviving docking, playback, native Preview move and resize, close-to-dock, main window shutdown, restart with the saved Preview bounds and layout reset. The monitor tests simulate a missing monitor, negative desktop coordinates and a display scale change. A physical second monitor and native export dialog with detached Preview remain manual checks.

## Objective

Let an editor give more room to the image while judging grain, then enlarge the graph to trace connections. Support rearranging the workspace on one screen and moving a panel to a second monitor while working on the same scene.

## User workflow

1. Open a scene in the familiar layout. Drag the divider below the timeline upward to enlarge Scene graph or downward to enlarge Preview. Drag the sidebar divider left to widen Inspector.
2. Drag the **Scene graph** header to the right edge of **Preview**. A highlighted region shows where the graph will land. Drop to work side by side, then adjust the new divider.
3. Choose **Detach** from the Preview header menu. Move the resulting native window to another monitor and resize or maximize it. The graph expands into the space Preview left behind.
4. Select a graph node and save a change in Inspector. Watch the detached Preview update. Scrub there and export that frame from the main File menu.
5. Choose **Dock back** or close the detached window to return the panel. Use **View → Reset layout** to bring everything home.

```text
Default                        Side by side                   Two monitors
┌─────────────────┬─────────┐  ┌─────────┬─────────┬───────┐  ┌─────────┬───────┐  ┌─────────────────┐
│ Preview         │ Tools   │  │ Preview │ Graph   │ Tools │  │ Graph   │ Tools │  │ Preview         │
│ Play + timeline │         │  │         │         │       │  │         │       │  │                 │
├─────────────────┤         │  │         │         │       │  │         │       │  │                 │
│ Scene graph     │         │  │ Timeline│         │       │  │         │       │  │ Play + timeline │
└─────────────────┴─────────┘  └─────────┴─────────┴───────┘  └─────────┴───────┘  └─────────────────┘
```

The diagrams label the tabbed sidebar as Tools.

## Panel behavior

| Panel | Moves together | State preserved during a layout change |
| --- | --- | --- |
| Preview | Image, transport, scrubber and clip lanes | Frame, Fit or manual zoom, pan and clip selection |
| Scene graph | Canvas, connections and toolbar | Selection, Fit or manual zoom and viewport center |
| Sidebar | Inspector, Library and Project tabs | Active tab, unsaved form values, search and scroll |

- **Resize.** Give every shared edge a thin divider with a wider pointer target, a resize cursor and a hover highlight. Resize both neighbors live. Clamp each side to usable minimums. Keep the transport visible and scroll long clip lists or forms inside their panels. Double-click resets just that divider. Support focusable separators with orientation, accessible names, current values and arrow-key adjustment.
- **Move.** Use a dedicated header grip, including one beside the sidebar tabs. Highlight valid top, bottom, left and right splits of the target panel. Collapse the vacated space. Escape, pointer cancellation or an invalid drop restores the original layout. Keep toolbar clicks, tab selection, node interaction, image pan and scrubbing separate from dragging. Provide equivalent keyboard-accessible placement commands in the panel menu.
- **Detach.** Each group can occupy its own movable, resizable Tauri window. Keep at least one group docked in the main window with File, View and status. Remember the previous neighbor, side and proportion for docking back. If that neighbor has moved, choose a valid visible split. A failed window launch leaves the original panel usable. Closing the main window ends the whole session.
- **Focus.** Focus temporarily expands the chosen docked panel inside the main window. Restore or Escape returns to the custom splits. Detached windows stay in place and use native maximize and restore. Preserve graph Focus pausing playback. Escape cancels an active drag before exiting Focus.

## Ownership and storage

- The main editor owns one scene session, selection, current frame and CLI edit queue. Detached panels send actions to that session and receive updates for the active scene revision. Ignore stale messages after a scene switch, reload or window close. Keep file dialogs and writes under main-window control.
- The visible Preview owns the single active playback loop and renderer. On transfer, pause at the current frame, initialize the destination from the validated plan and confirm a successful draw before releasing the old view. Leave playback paused for explicit resume. Export captures the requested frame at project resolution from the active Preview. Avoid streaming images between windows during playback.
- Store versioned layout preferences locally per user, separate from the project. Save the split directions, panel IDs, proportions and detached window bounds on completed changes. Keep drafts, playhead and Focus transient. Layout changes must leave `scene.graph.json`, library files and renders untouched.
- Validate saved layouts for missing or duplicate panels, invalid ratios and unreachable windows. Adjust bounds to visible work areas after monitor or display-scale changes. Dock any window that cannot be recovered. Fall back to the default layout if preferences are corrupt. Reset layout must also work with no scene open.

## Implementation phases

1. **Resizable grid.** Replace the fixed tracks in `gui/src/index.html` and `gui/src/style.css` with splitters. Isolate layout state and pointer/keyboard handling in dedicated GUI modules. Reuse the resize observers in `preview.js` and `graph.js`. Verify both dividers before adding movement.
2. **Docking.** Represent the workspace as nested horizontal or vertical splits with one panel per leaf. Implement placement previews, cancellation, keyboard moves, local persistence, reset and Focus restoration. Keep `gui/src/app.js` responsible for coordination.
3. **Native windows.** Separate panel mounting from the single-document startup in `app.js` and `navigation.js`. Adapt `playback.js` and `timeline.js` for Preview handoff. Add window lifecycle and narrowly scoped messaging under `gui/src-tauri/`. Verify detaching Preview first, then graph and sidebar. Recover a lost window without duplicating a panel or applying a command twice.
4. **Verification and guide.** Exercise the workflows below in the browser harness and native desktop app. Document gestures, keyboard alternatives, recovery and multi-monitor use in the editor guide.

## Boundaries

Keep the existing default arrangement and compact dark UI. The first version moves the three groups above. Individual sidebar tabs, a standalone timeline, arbitrary tab stacks, named workspace presets and multiple independent scene sessions are deferred. No graph schema, CLI syntax, shader, node library or VPS changes.

## Acceptance checks

- [x] Check split limits for all placements at the minimum desktop size. Test mouse and keyboard resizing, reset and rejection of layouts too small for their panels.
- [x] With a temporary copy of `sample-project/orange-grain/scene.graph.json`, move the graph beside Preview, adjust a split, cancel a drag and enter and leave Focus. Check graph connections, zoom, Fit, sidebar drafts and the original scene file.
- [x] Detach each group and check selection, playback, draft transfer and docking. Verify native movement, resize and close on Preview.
- [x] With a temporary copy of `sample-project/film-wear/scene.graph.json`, play, detach, resume, scrub and edit across windows. Compare frame 12 at 1920 × 1080 before and after docking and against the CLI. Separate renders showed occasional rounding differences. Allow at most 16 differing channel values across the image, each within one 8-bit step. Check exact PNG equality separately for the grain scene. Open Orange Grain while detached and check the frame, fps and clips.
- [x] Restart with a custom layout. Cover missing monitors and display scaling in Rust tests. Check corrupt preferences, failed detach and reset without writing to the scene.
- [ ] Move each native panel to a second display, change display scale, then disconnect the monitor. Confirm reachability and the main View menu fallback. Verify detached export with the native save dialog.

## Related documents

- [Desktop editor guide](../../gui/README.md)
- [Default workspace and playback](TASK-ORDER_SIMPLIFY_EDITOR.md)
- [Preview zoom and Focus](TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md)
- [Scene graph navigation](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Native PNG export](TASK-ORDER_TAURI_PNG_EXPORT.md)
