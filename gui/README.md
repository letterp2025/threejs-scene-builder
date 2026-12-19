# Desktop editor

Run `npm run app` from the checkout, or pass a graph with `npm run app -- output/grain/scene.graph.json`. The first run builds the Rust application and embeds the frontend. The development executable uses Node and the CLI from its original checkout.

1. Open a JSON graph, start a blank scene or use **Create grain scene** with a new filename.
2. Search the library. Click a node or element to add it. The first layer becomes the output.
3. Select a block to inspect properties, edit values and choose **Save changes**. Edits write to the graph immediately on save. Select **Scene settings** for size, frame count and fps.
4. Use an input selector to connect another node. Choose **Local value** to disconnect. **Use as output** selects the final layer. Connected inputs override local values.
5. Select the target before choosing an animation. Click its timeline bar to change timing in the inspector. Release the frame slider to request a PNG. **Export PNG** downloads the native rendered image.
6. Hover over the preview image and use the mouse wheel to zoom toward that point, from Fit up to 800%. Drag the zoomed image to pan, or use **Fit** to show the complete frame. **Focus** expands only the Preview panel. Use **Restore** or Escape to return.
7. Hover over the scene graph and use the mouse wheel to zoom toward the pointer. The graph toolbar also has zoom, **Fit**, and **Focus** controls. With the graph canvas focused, use `+` and `-` to zoom and `0` to fit. Focus expands only the graph panel. Use **Restore** or Escape to return. Data connections are curved arrows, and animation targets use dashed links.
8. Choose **Reload** after CLI changes. Save edits before switching blocks. Use one writer at a time.

The client invokes structured CLI commands through Tauri. A snapshot may take several seconds. During rendering the previous image can remain visible. Export becomes available when the latest requested frame arrives. The timeline supports frame inspection and clip editing. Use the CLI for a full frame sequence.

The graph card, connection, zoom, and focus implementation is recorded in the [scene graph node visuals task order](../docs/TASKS/TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md). Preview-only zoom and focus behavior is recorded in the [preview zoom and focus task order](../docs/TASKS/TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md).
