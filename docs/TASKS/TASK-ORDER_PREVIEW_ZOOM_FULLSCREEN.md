# Task Order: Preview Zoom and Focus Mode

- **Task ID:** THREEJS-GUI-003
- **Status:** Implemented; desktop visual review pending
- **Last updated:** 2026-12-19

## Implementation record

The Preview panel now has pointer-centered wheel zoom that activates only over the rendered image, pointer drag panning while zoomed, zoom buttons, **Fit**, and a preview-only focus mode. Zoom ranges from Fit at 100% to 800%. The application header remains available in focus mode. Zoom and pan transform the on-screen image while **Export PNG** continues to use the original full-resolution data URL.

JavaScript syntax checks passed for the GUI modules. `cargo check --locked --offline --manifest-path gui/src-tauri/Cargo.toml` passed. Manual desktop interaction and visual review remain pending.

## Objective

Make the rendered image easier to inspect by adding zoom controls and a preview-only expanded view. Keep this task scoped to the Preview panel. The preview can occupy the editor content area while the application header remains available, and the user can return to the normal layout without losing the open scene or selected frame.

## Original behavior

- `gui/src/index.html` places the Preview heading and image monitor in the central editor section.
- The rendered PNG is shown in `#monitor` with `object-fit: contain` so its aspect ratio is preserved.
- The app has a global **Export PNG** button. The displayed image has no zoom, pan, fit, or preview-only expanded-view controls.
- The graph, library, inspector, and timeline share the window with the preview.

## Design direction

- Add preview-local controls for zoom in, zoom out, fit/reset, and expand/restore in or next to the Preview header.
- Let the mouse wheel zoom the rendered image when the pointer is over the preview image. Anchor zoom at the pointer so the inspected detail stays under the cursor. Wheel input elsewhere must not change preview zoom.
- Keep the image's aspect ratio. When zoomed beyond fit, allow the user to pan the enlarged image inside the monitor.
- Add a preview-only focus mode that expands the preview monitor into the editor content area. Keep the application header and file/export controls available. Provide a visible restore control and let Escape leave focus mode.
- Preserve the current graph, scene, selected frame, and inspector state when entering and leaving focus mode.
- Make zoom and pan presentation-only. Export PNG must continue to save the original rendered image at its native resolution.
- Disable image-specific zoom and pan when there is no rendered PNG. Keep the empty-state prompt usable.

## User workflow

1. Render or open a scene as usual.
2. Hover over the preview image and use the mouse wheel to inspect detail around the pointer.
3. Pan the zoomed image to inspect another area, or use **Fit** to return to the full frame.
4. Use the Preview expand control to focus on the image, then restore the normal editor layout with the restore control or Escape.
5. Export the PNG and receive the same full-resolution render regardless of the current on-screen zoom or pan.

## Data ownership

- Scene settings, graph values, frame selection, and render output remain owned by the existing graph and CLI/runtime.
- Zoom, pan, and focus mode are transient GUI presentation state. They must not be written to graph JSON or alter renderer inputs.
- This task changes only the Preview panel and its layout behavior. Scene graph zoom and focus behavior are tracked separately in the [scene graph node visuals task order](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md).

## Requirements

- Provide discoverable zoom-in, zoom-out, fit/reset, and expand/restore controls in the Preview panel.
- Wheel zoom is active only over the rendered preview image, is centered on the pointer, and cannot scroll or zoom the graph by accident.
- Keep the full image visible in Fit mode without distortion. Bound zoom to usable minimum and maximum values.
- Support pointer panning while zoomed and keep the image clipped to the preview monitor.
- Preview focus mode gives the image the available editor content area while retaining the app header and essential controls.
- Restore mode returns to the previous panel arrangement and retains the open file and current frame.
- Provide keyboard operation, visible focus, accessible labels, and an Escape path from focus mode.
- Export PNG saves the native rendered PNG, unaffected by zoom, pan, or focus mode.
- Avoid adding a rendering dependency. Use the existing image preview and frontend.

## Boundaries

- Do not change the scene graph, CLI, Three.js renderer, output dimensions, frame selection, or PNG contents.
- Do not add zoom or full-screen controls to the scene graph as part of this task. Those controls belong to the separate graph visuals task order.
- Do not hide or modify graph interactions as a side effect of preview wheel handling. The preview owns zoom only while the pointer is over its image.
- Do not request operating-system window full screen. Focus mode expands the Preview panel within the existing application window and keeps the application header available.
- Do not redesign the inspector, library, graph, or timeline beyond the temporary layout changes needed to focus the preview.

## Implementation phases

1. **Interaction specification:** define zoom range, pointer anchoring, pan behavior, fit behavior, and panel focus/restore states.
2. **Preview controls and transform:** add preview-local controls and implement bounded pointer-centered zoom and pan without changing the source image.
3. **Preview focus mode:** expand the preview monitor across the editor content area, retain application-level controls, and restore the previous layout with the Escape key or restore control.
4. **Accessibility and responsive refinement:** verify keyboard use, visible focus, accessible labels, narrow window behavior, and empty-state behavior.
5. **Review and documentation:** verify that exported PNGs remain native resolution and document the preview controls in the desktop guide.

## Acceptance checks

- The Preview panel offers zoom in, zoom out, fit/reset, and expand/restore controls.
- Mouse-wheel input zooms only when the pointer is over the preview image and keeps the point under the cursor anchored.
- The enlarged image can be panned within the monitor, and Fit restores the complete undistorted frame.
- Preview-only focus mode expands the preview, leaves application-level controls accessible, and exits with Escape or a visible restore control.
- Returning from focus mode retains the current scene and frame and restores the normal editor layout.
- The library, scene graph, inspector, and timeline keep their existing behavior outside Preview focus mode.
- Exported PNG dimensions and pixels are independent of zoom, pan, and focus mode.
- No preview zoom or focus state is written to scene graph JSON.

## Open decisions

- Is 800% sufficient for detailed inspection of expected 4K renders?
- Should zoom remain unchanged when a new frame arrives, or should a changed render reset to Fit? Prefer retaining the user's zoom when resolution is unchanged.
- Should double-click toggle between Fit and the last zoom level, or are the visible controls and wheel sufficient?

## Related documents

- [Desktop editor guide](../../gui/README.md)
- [Scene graph node visuals task order](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Original Three.js CLI task order](TASK-ORDER_THREEJS_CLI.md)
