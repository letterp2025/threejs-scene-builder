# Desktop editor

Run `npm run app` from the checkout, or pass a graph with `npm run app -- output/grain/scene.graph.json`. The first run builds the Rust application and embeds the frontend. The development executable uses Node and the CLI from its original checkout.

1. Open a JSON graph, start a blank scene or use **Create grain scene** with a new filename.
2. Search the library. Click a node or element to add it. The first layer becomes the output.
3. Select a block to inspect properties, edit values and choose **Save changes**. Edits write to the graph immediately on save. Select **Scene settings** for size, frame count and fps.
4. Use an input selector to connect another node. Choose **Local value** to disconnect. **Use as output** selects the final layer. Connected inputs override local values.
5. Select the target before choosing an animation. Click its timeline bar to change timing in the inspector. Release the frame slider to request a PNG. **Export PNG** downloads the displayed image.
6. Choose **Reload** after CLI changes. Save edits before switching blocks. Use one writer at a time.

The client invokes structured CLI commands through Tauri. A snapshot may take several seconds. During rendering the previous image can remain visible. Export becomes available when the latest requested frame arrives. The timeline supports frame inspection and clip editing. Use the CLI for a full frame sequence.

Planned graph card, connection, zoom, and focus behavior is tracked in the [scene graph node visuals task order](../docs/TASKS/TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md). Preview-only zoom and focus behavior is tracked separately in the [preview zoom and focus task order](../docs/TASKS/TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md).
