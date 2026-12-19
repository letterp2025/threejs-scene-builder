# Task order · Simplify the Scene Builder workspace

**THREEJS-GUI-004** · 2026-12-19 · Implemented

## Implementation record

The compact File menu and three right-hand tabs replace the large toolbar and separate sidebars. Preview includes the transport and clip lanes. Animation cards now sit alongside their targets to keep the graph readable. Graph focus pauses playback.

The CLI prepares one validated playback plan. The desktop frontend uses the same Three.js rendering and track sampling code as the CLI. The playhead follows elapsed time at project fps, so slow devices can skip display frames. Export redraws the paused frame at its native size.

The offline Tauri build and both Node tests passed. Headless Edge exercised scene creation, library additions, project edits, play/pause, seek, replay, focus, restore, keyboard menu navigation and opening a scene. The exported grain PNG matched the CLI snapshot byte for byte at 640 × 360. Screenshots were reviewed at 1320 × 860 and 960 × 660. Tests used the real CLI with a stand-in for the desktop IPC bridge and file dialog. Native WebView2 interaction remains unverified.

## Objective

Give most of the window to the current frame and graph. Keep playback next to the image, consolidate editing tools on the right and move scene commands into a compact File menu. Remove the in-app logo and starter banner.

## Workflow and layout

```text
File                    scene.graph.json                     status
┌─────────────────────────────────────┬───────────────────────────┐
│ Preview                 zoom, focus │ Inspector Library Project │
│                                     │                           │
│             image                   │ one active tab            │
│                                     │                           │
│ Play   frame ────────────────   fps │                           │
│        clip lanes                   │                           │
├─────────────────────────────────────┤                           │
│ Scene graph             zoom, focus │                           │
│         clip  ┄┄┄▶  target          │                           │
└─────────────────────────────────────┴───────────────────────────┘
```

1. Use File to create a blank scene or grain starter, open a graph, reload it or export a PNG.
2. Add an entry from Library. Select a card or clip to inspect its properties. Use Project for width, height, frames and fps without losing the selection.
3. Play from the current frame, pause to inspect, or scrub. Stop at the final frame. Playing again from the end restarts the scene.
4. Focus either panel independently. Preview keeps its timeline. Restore or press Escape to return.

## Requirements and boundaries

- Keep the top bar short, align controls with panel titles and keep the two work areas visible at the minimum desktop window size. Keep the existing dark palette and a restrained accent on the playhead and active tab.
- Preserve library search, inspector editing, graph connections, clip selection, zoom, pan, focus and native PNG export. Support keyboard access to the menu and tabs.
- Use the project frame rate and the shared renderer and animation math. Avoid spawning a browser or writing a PNG per playback frame. Protect against stale frames on edits and file switches.
- No changes to the graph format, VPS workflow, native window chrome, video encoding or audio playback.

## Ownership and storage

The project's graph JSON owns settings, nodes, links, clips and output. The CLI validates and saves edits. The editor owns transient selection, tabs, playhead, playback and viewport state. Keep generated frontend assets out of Git.

## Implementation phases

1. Replace the header and panel grid. Split sidebar navigation, project settings and file commands into focused components.
2. Integrate the timeline into Preview, add Play and Pause, and share render and timing code with the CLI.
3. Check interaction, layout, render consistency and desktop build. Update the editor guide.

## Acceptance checks

- The File menu exposes every scene command. No logo, left sidebar, separate timeline footer or starter banner remains.
- A blank scene can be populated, a card or clip opens Inspector and settings save to the same file. Tab switching and playback leave unsaved fields alone.
- Scrubbing and playback display the expected frames. Pausing, replaying, changing settings and opening another scene work without stale renders.
- Both focus modes restore the workspace. Export preserves project resolution at any zoom.
- Check the minimum and default desktop sizes, the CLI render path and the Tauri build.

## Related documents

- [Editor guide](../../gui/README.md)
- [Scene graph visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Preview zoom and focus](TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md)
- [CLI and runtime](TASK-ORDER_THREEJS_CLI.md)
