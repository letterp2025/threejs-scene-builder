# Desktop editor

Run `npm run app` from the checkout, or open a project with `npm run app -- sample-project/grain/scene.graph.json`. Cargo assembles the frontend in the ignored `gui/dist/` directory and embeds it in the desktop app. Keep the checkout and its local Node dependencies available.

## Workspace

- **File** opens the scene menu. Choose **New scene** for a blank graph, **New grain scene** for a grain layer, or **Open scene** for an existing graph. Use a fresh filename when creating a scene.
- **Preview** shows the image with playback and clip lanes directly underneath.
- **Scene graph** shows nodes, elements and animations. Solid arrows carry data. A dashed arrow points from an animation to its target.
- **Highlights** in the Scene graph toolbar lists saved teaching steps in order. Select a name, or use **Previous** and **Next**, to show and zoom into only that step's cards and their internal connections. Select **Show full graph** to reveal all cards while keeping the lesson selected, then select **Focus highlight** to return to its members. Choosing **None** clears the focus. Drag empty graph canvas to pan freely in any direction, including into space before the graph layout starts. Dragging cards does not move them. A yellow underline on the picker indicates that the graph has saved highlights. **New**, **Edit**, and **Remove** manage the steps; choose member cards and clips in the editor form.
- The right sidebar holds **Inspector**, **Library** and **Project**. Use the arrow keys to switch tabs when a tab has focus.

### Expand or collapse a composition

Use **Expand** on a composition card to see its contents and boundary plugs. **Collapse** returns to a single named card with its outside connections. Existing compositions start collapsed when opening a project. The buttons change only the editor view.

Search **Library** for **Composition** to insert one. A new composition opens immediately. Set its name and frame settings in the Inspector. The Library shows where new nodes will go. Select the last inner layer and choose **Use as composition output**, then collapse the composition and connect its layer to an outside node. Use **Composition inputs** to edit connections from outside. A shared source stays outside the border.

The preview and transport follow the scene. Clip lanes show the open composition's local frames. A nested composition can have its own frame size, pixel aspect ratio, frame rate and duration. **Ungroup composition** permanently removes that node and brings its members into the parent graph.

### Arrange your workspace

- **Resize** by dragging a divider. For a larger graph, drag the divider under the timeline upward. For a wider Inspector, drag the sidebar divider left. Double-click a divider to reset it. You can also Tab to a divider and use arrow keys. Hold Shift for larger steps.
- **Move** a panel by dragging the six dots at the left of its header toward an edge of another panel. Release when the blue outline shows the placement you want. Escape cancels the drag. Click the dots or press Enter on them to choose a placement by name.
- **Detach** a panel from its dot menu or the **View** menu. Move and resize the new window using the operating system's title bar and borders. At least one group stays in the main editor. Preview takes the timeline with it, and the three sidebar tabs travel together.
- **Dock back** returns a window to its previous split. Closing the detached window does the same. The main **View** menu also lets you bring back a panel from a disconnected display. Closing the main window ends the whole session.
- **View → Reset layout** restores the original arrangement. Panel positions and sizes are saved locally across launches. Layout changes leave your scene file untouched.

Moving Preview between windows pauses playback at the current frame. Press **Play** to resume. Edit from either window and use **File → Export PNG** in the main window for the paused frame. A detached panel uses native maximize and restore. Focus in the main editor leaves detached windows in place.

## Edit a scene

1. In **Library**, search for a node or element and click it to add it. The first layer becomes the output.
2. Select a card to view its **Inspector**. Edit properties and choose **Save changes** to write to the graph. Save before selecting a different item or reloading.
3. Use an input selector to connect a source. Connected inputs override local values. Choose **Local value** to disconnect. **Use as output** selects the final layer.
4. Select a target card, open **Library** and choose an animation. Select its timeline bar or graph card to adjust timing.
5. In **Project**, set width, height, frame rate and total frames. Duration in seconds follows these values. Saving settings preserves explicit clip lengths.
6. Use **File → Reload** after CLI changes. Use one writer per graph.

The Library shows known construction patterns when its search is empty. A partial match names the entries it found and offers one next action. A complete match explains the recognized construction. The shared patterns live in `library/patterns/`; accepting a suggestion performs the listed graph edit.

The Inspector groups optional fields under **Advanced** and **Expert**. Select **Unpack into nodes** on a saved element to edit its underlying operations. This replaces that instance in the project graph. See the [sample walkthroughs](../USER_GUIDE.md#explore-the-visual-library).

## Review and export

Use **Play** to start from the current frame and **Pause** to stop there. Drag the slider or use its arrow keys for individual frames. Playback stops at the last frame. Play again to restart. For a still, pause and use **File → Export PNG**. A native save dialog opens in the folder containing the scene graph and suggests a frame-specific PNG name. Confirm the location to save the current frame at the project dimensions, regardless of preview zoom. Cancel to return without exporting. Use the [CLI](../cli/README.md) for a numbered sequence.

- Wheel over the image to zoom from Fit to 800%. Drag to pan. Preview **Focus** keeps the timeline with the image.
- Wheel over the graph to zoom around the pointer and drag empty graph canvas to pan freely in any direction. With its canvas focused, use `+`, `-` and `0` for zoom and Fit. Graph **Focus** pauses playback.
- Use **Restore** or Escape to exit either focus mode. The File menu remains available.

The CLI validates the graph and prepares one playback plan per revision. The editor uses the shared WebGL 2 renderer and timeline sampling code. Playback follows the project clock and may skip display frames when rendering is slow. Scrubbing and export target individual frames.

For [video](../cli/README.md#video), add **video source** in Library and enter a project-relative H.264 MP4 path. Set the start frame, source in point and visible duration in Inspector. Shorten the duration if the remaining project exceeds the footage. Connect two layers to a transition and attach a transition animation. Cover the whole transition with both sources, or use a one-frame cut at the incoming start. **File → Export MP4 (silent)** exports the full saved project through the CLI.

## Verification

Run `node --test tests/*.test.js` from the repository root. The editor test uses a temporary project, the installed Chromium browser, real CLI commands and a stand-in for native dialogs and IPC.

See the [docking task order](../docs/TASKS/TASK-ORDER_DOCKABLE_WORKSPACE.md), [original workspace](../docs/TASKS/TASK-ORDER_SIMPLIFY_EDITOR.md), [scene graph task order](../docs/TASKS/TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md) and [preview task order](../docs/TASKS/TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md).
