# Desktop editor

Run `npm run app` from the checkout, or open a project with `npm run app -- sample-project/grain/scene.graph.json`. Cargo assembles the frontend in the ignored `gui/dist/` directory and embeds it in the desktop app. Keep the checkout and its local Node dependencies available.

## Workspace

- **File** opens the scene menu. Choose **New scene** for a blank graph, **New grain scene** for a grain layer, or **Open scene** for an existing graph. Use a fresh filename when creating a scene.
- **Preview** shows the image with playback and clip lanes directly underneath.
- **Scene graph** shows nodes, elements and animations. Solid arrows carry data. A dashed arrow points from an animation to its target.
- The right sidebar holds **Inspector**, **Library** and **Project**. Use the arrow keys to switch tabs when a tab has focus.

## Edit a scene

1. In **Library**, search for a node or element and click it to add it. The first layer becomes the output.
2. Select a card to view its **Inspector**. Edit properties and choose **Save changes** to write to the graph. Save before selecting a different item or reloading.
3. Use an input selector to connect a source. Connected inputs override local values. Choose **Local value** to disconnect. **Use as output** selects the final layer.
4. Select a target card, open **Library** and choose an animation. Select its timeline bar or graph card to adjust timing.
5. In **Project**, set width, height, frame rate and total frames. Duration in seconds follows these values. Saving settings preserves explicit clip lengths.
6. Use **File → Reload** after CLI changes. Use one writer per graph.

The Inspector groups optional fields under **Advanced** and **Expert**. Select **Unpack into nodes** on a saved element to edit its underlying operations. This replaces that instance in the project graph. See the [sample walkthroughs](../USER_GUIDE.md#explore-the-visual-library).

## Review and export

Use **Play** to start from the current frame and **Pause** to stop there. Drag the slider or use its arrow keys for individual frames. Playback stops at the last frame. Play again to restart. For a still, pause and use **File → Export PNG**. A native save dialog opens in the folder containing the scene graph and suggests a frame-specific PNG name. Confirm the location to save the current frame at the project dimensions, regardless of preview zoom. Cancel to return without exporting. Use the [CLI](../cli/README.md) for a numbered sequence.

- Wheel over the image to zoom from Fit to 800%. Drag to pan. Preview **Focus** keeps the timeline with the image.
- Wheel over the graph to zoom. With its canvas focused, use `+`, `-` and `0` for zoom and Fit. Graph **Focus** pauses playback.
- Use **Restore** or Escape to exit either focus mode. The File menu remains available.

The CLI validates the graph and prepares one playback plan per revision. The editor uses the shared WebGL 2 renderer and timeline sampling code. Playback follows the project clock and may skip display frames when rendering is slow. Scrubbing and export target individual frames.

## Verification

Run `node --test tests/*.test.js` from the repository root. The editor test uses a temporary project, the installed Chromium browser, real CLI commands and a stand-in for native dialogs and IPC.

See the [workspace task order](../docs/TASKS/TASK-ORDER_SIMPLIFY_EDITOR.md), [scene graph task order](../docs/TASKS/TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md) and [preview task order](../docs/TASKS/TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md).
