# Task Order: Save PNG Export in the Scene Project

- **Task ID:** THREEJS-GUI-004
- **Status:** Implemented; automated checks pass and the native picker was confirmed
- **Last updated:** 2026-12-19

## Implementation record

The editor now opens a native PNG save dialog in the folder containing the current graph, suggests `frame-000000.png` for frame zero (with the selected frame number), and writes captured PNG data through the Tauri host. The status area reports the saved path only after the file is written. Canceling returns to Ready without writing. The user confirmed that the native picker opens.

`cargo fmt --check` and `cargo test --locked --offline --manifest-path gui/src-tauri/Cargo.toml` pass. The Rust tests verify PNG byte writing and invalid data rejection. `node --test tests/editor.test.js` passes all three tests; the editor test stubs the native dialog/IPC and verifies the selected-frame PNG is written to a project-relative path with expected dimensions and pixels, including cancellation behavior.

## Objective

Make **File → Export PNG** reliably save the currently selected frame as a PNG in the open scene's project folder. The exported image must retain the scene's full configured resolution, regardless of preview zoom, pan, or focus mode.

## Original findings

- `gui/src/playback.js` captures the current WebGL frame with `canvas.toBlob()`, creates an `<a download>` link, and clicks it. It reports an exported filename after the click, but does not choose or control the destination.
- `gui/src-tauri/src/main.rs` provides a native file dialog for opening or creating scene JSON files. There is no native PNG destination dialog or PNG file-writing command.
- `tests/editor.test.js` passes its PNG export checks in Chromium. It listens for a browser download and checks image dimensions and pixels. The test stubs Tauri IPC and does not exercise the actual Windows Tauri webview or a project-folder destination.
- The graph file's parent directory is the available definition of the current project folder; there is no separate project manifest or project-root setting.

## User workflow

1. Open a scene, select or pause on a frame, and choose **File → Export PNG**.
2. A native PNG save dialog opens in the directory containing the current scene graph. It suggests a frame-specific filename such as `frame-000071.png`.
3. The user confirms the destination. The editor saves the current frame there and shows the saved path in the status area. The user can choose another directory when needed.
4. Canceling the dialog leaves the scene unchanged and does not report a failed export.

## Data ownership

- The graph file and its parent directory determine the open scene and default export location.
- The shared renderer produces the PNG pixels at the graph's configured width and height.
- The Tauri host owns the native save dialog and writing the confirmed PNG bytes to disk.
- Exported PNGs are project outputs. Exporting does not modify the graph JSON or library definitions.

## Requirements

- Replace the browser-only download path with a Tauri-managed save flow that works in the packaged desktop webview.
- Open the native save dialog in the directory containing the current graph and suggest a filename identifying the selected frame.
- Save valid PNG bytes to the user-confirmed path. Preserve native scene dimensions and current-frame contents.
- Keep export independent of preview zoom, pan, and focus presentation state.
- Clearly report success with the destination path and surface actionable errors when capture or file writing fails.
- Treat dialog cancellation as a normal no-op.
- Confirm overwrite behavior through the native save dialog before replacing an existing file.
- Keep numbered sequence rendering in the CLI; this editor action exports one selected frame.

## Boundaries

- Do not change graph schema, renderer output, project settings, timeline behavior, or CLI sequence rendering.
- Do not default to the Scene Builder checkout or a global downloads folder; default to the open graph's parent directory, including when the user's project itself is inside a repository.
- Do not silently overwrite files or claim success before the file has been written.
- Do not add a project manifest solely to determine the export directory; use the open graph's parent directory.

## Implementation phases

1. **Reproduce and isolate:** compare the existing Chromium download test with the actual Windows Tauri export action; record where the browser-based behavior stops or saves its file.
2. **Native destination flow:** add a PNG save dialog that starts from the open graph's parent directory and suggests a frame-specific name.
3. **Native file writing:** pass the captured PNG data to the Tauri host, write it to the selected path, and return the final path or a useful error.
4. **Failure and cancellation handling:** ensure a canceled dialog is harmless and capture, IPC, and filesystem failures appear in the status area without a false success message.
5. **Verification and documentation:** extend automated coverage for dialog selection, cancellation, dimensions, and file contents; manually export from the Windows Tauri app into a temporary scene project and document the workflow in `gui/README.md`.

## Acceptance checks

- In the Windows Tauri app, **File → Export PNG** opens a native save dialog in the folder containing the current graph.
- The suggested filename identifies the selected frame, and confirming it creates a PNG at the chosen project path.
- The written PNG opens as a valid image and has the scene's configured dimensions and current-frame pixels.
- Export works while preview zoomed, panned, or focused, with output pixels unchanged.
- Canceling does not create a file, modify the graph, or show an export error.
- Filesystem or capture failures are visible, actionable, and never show a success status.
- Existing Chromium export coverage and CLI rendering behavior remain valid.

## Related documents

- [Desktop editor guide](../../gui/README.md)
- [Preview zoom and focus task order](TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md)
- [CLI rendering guide](../../cli/README.md)
