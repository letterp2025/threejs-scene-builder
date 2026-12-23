# User Guide

Three.js Scene Builder uses a project-owned JSON scene graph. Create a folder for a scene anywhere on your computer, then create a graph file inside it. The CLI and desktop editor both open and edit that same file.

## What goes in the project folder?

The graph file is the editable source for one scene. It stores:

- Output settings: width, height, frames per second and frame count.
- Node and element instances, including the property values chosen for each instance.
- Links between node inputs and outputs.
- Animation instances, their timing and the node or element they target.
- Named compositions, their members and their finished layers.
- The selected output layer.

Referenced image files belong in the project folder too. Their paths are relative to the graph file. Preview images and frame sequences can also be saved there, usually in a separate `renders/` folder.

For example:

```text
my-scene/
  scene.graph.json
  assets/
    background.png
  renders/
```

## What comes from the Scene Builder repo?

The repo supplies the definitions and implementation used to interpret the graph:

- **Nodes (`NODE`)** are individual operations, such as generating grain, loading an image or compositing layers.
- **Elements (`ELM`)** are reusable arrangements of nodes and connections. Their manifests expose selected controls as properties on one project instance.
- **Animations (`ANM`)** describe tracks that change properties over a range of frames.
- The shared runtime validates and renders the graph through Three.js.

The graph stores stable library IDs such as `ELM-noise-grain` and `NODE-mask-noise`, plus the version and values for each instance. It does not copy the library definitions or Three.js code into the project. An element's internal node arrangement stays in the library; the project stores values for the element's exposed controls.

The graph's `schema` field identifies the graph format version. The library definitions describe valid properties and ports, and the builder enforces them. In other words, the graph JSON conforms to the schema; the schema is not a second file where scene values are stored.

## Create and render a scene with the CLI

Run these commands from the Scene Builder repo root. Set `$project` to a folder where you want to keep this scene:

```powershell
$project = 'D:\Videos\my-scene'
New-Item -ItemType Directory -Force -Path $project | Out-Null
$graph = Join-Path $project 'scene.graph.json'

node cli/main.js list
node cli/main.js new $graph width=1920 height=1080 fps=30 frames=120
node cli/main.js add $graph dust ELM-noise-grain
node cli/main.js set $graph dust opacity=0.12 threshold=0.995
node cli/main.js validate $graph
node cli/main.js preview $graph 0 renders/still.png
```

`new` creates the graph file. `add` creates a scene instance and puts its default property values in the graph. `set` changes those saved values. `preview` renders a still; its output path is relative to the graph folder unless you give an absolute path. The project folder does not have to be inside the repo.

Discover library items with `list`, `search TERM` or `inspect LIBRARY-ID`. Use `connect FILE FROM.port TO.port` to wire compatible ports, and `output FILE INSTANCE.layer` to select the final layer. For example, the [grain patches walkthrough](cli/README.md#grain-patches) shows a multi-node graph and a reusable element version of the same effect.

To render a numbered image sequence, choose a frame range and output directory:

```powershell
node cli/main.js render $graph 0 119 renders
```

See [CLI and Runtime](cli/README.md) for all commands, validation rules and graph fields.

## Edit the same scene in the desktop app

From the repo root, open the graph you created:

```powershell
npm run app -- $graph
```

The Library tab adds nodes, elements and animations. Select a graph card to edit its properties in Inspector. Project settings control resolution, frame rate and frame count. The editor saves changes back to the same graph JSON. Use **File > Reload** after changing the graph through the CLI; use one writer at a time for a graph.

To animate a flat layer, add **Transform**, connect the layer to its **source** and choose **Use as output**. Frame the starting pose, select the transform and add **Transform 2d** from **Library**. Click its timeline bar to edit the interval and relative changes in **Inspector**. See [the animation guide](library/animations/README.md#pan-zoom-and-turn-a-layer) for units and limits.

To save a still, pause at the desired frame and choose **File > Export PNG**. The native save dialog starts in the graph's folder and saves the current frame at the scene's full dimensions.

See [Desktop Editor](gui/README.md) for workspace controls and playback behavior.

## Build and fold a composition

Choose **+ Composition** in the Scene graph toolbar. You can check members in the dialog, Ctrl-click several cards first, or start with a highlight. In a lesson such as **Build card A**, the editor suggests keeping a background shared by A, B and C outside the composition. Review the input links, give the group a name and choose the **Finished layer**.

Click the green name above the final node to expand or collapse the group in place. Click the card itself to inspect that node. **Fit** brings everything into view. Highlights temporarily reveal their members. Selecting **None** restores your fold choices. Groups start collapsed when you reopen the project.

For example, use these connections to animate the letter separately from the finished card.

```text
letterA.layer → moveLetter.source → moveLetter.layer → cardA.foreground
backplate.layer → cardA.background
cardA.layer → moveCard.source → moveCard.layer → changeToB.from
```

1. Put `letterA`, `moveLetter` and `cardA` in the composition. Choose `cardA.layer` as its finished layer. For the inner transform use transparent edges to reveal the background.
2. Add **Transform 2d** to `moveLetter` to move the letter over the background. Add another clip to the outer `moveCard` to turn the entire card, including that moving letter. Both use the scene timeline.
3. To change the contents, add nodes through Library and choose **Edit** beside the green name to include them. To finish with an effect, first connect the current finished layer to the effect. Include it, select its output as the new finished layer and review which connections will follow it before saving.
4. In the final card's Inspector, use the regular inputs and **member inputs** to edit incoming connections while folded. To put one composition inside another, check it as a member of the enclosing composition or use **Inside** when creating a child.
5. **Edit → Ungroup** removes the grouping and keeps the nodes, clips and links. To remove the final node itself, choose another finished layer or ungroup first.

The project stores the grouping in [scene graph JSON](cli/README.md#compositions). Opening or closing a composition only changes the current view.

## Explore the visual library

Search for **Soft Light** in Library or use `node cli/main.js search "Soft Light"`. Both search IDs, descriptions, input names, property names, labels and dropdown options.

Open a sample with one of these commands. Edits save to the graph you open. Copy a sample folder first if you want to keep the original for comparison.

```powershell
npm run app -- sample-project/orange-grain/scene.graph.json
npm run app -- sample-project/film-wear/scene.graph.json
npm run app -- sample-project/orbit/scene.graph.json
npm run app -- sample-project/crystal/scene.graph.json
```

- In **Orange Grain**, select **merge**. Change **Blend mode**, adjust opacity and open **Advanced** to switch the blend space. This still represents the peak of the original Soft Light pulse.
- In **Film Wear**, select **dust** to change the scratch count or dust opacity. Choose **Unpack into nodes** to replace this instance with its five editable nodes. Save property edits before unpacking. The output keeps the instance ID and the flicker clip follows the grain. Unpacking saves immediately and has no automatic regroup action.
- In **Orbit**, press Play and inspect **ring**. Change geometry, or follow the connections to edit the lens, light and textured material. The stars use the project time and a seed.
- In **Crystal**, select **crystal** to point the model at a different OBJ inside the graph folder. The importer takes static faces. Connect a material in Inspector to choose its finish.

Core fields appear first. Expand **Advanced** and **Expert** where available. Hover over a label for help and units. Input selectors appear when there is a compatible source. Expand **Number inputs** to connect numeric controls. See the [property reference](docs/NODE_CAPABILITIES.md) for supported controls and limits.

## How rendering uses the graph

1. The CLI or editor reads the project graph.
2. The builder looks up every `ref` and `version` in the repo's node, element and animation library, then validates values and connections.
3. Elements are expanded into their underlying nodes; animation tracks are evaluated at the requested frame.
4. The shared renderer creates the frame. The CLI writes PNG files, and the editor shows the frame or exports it.

This means a graph is a compact scene recipe. To reopen or render it reliably, keep its referenced assets with the project and use a Scene Builder checkout that contains the referenced library versions and runtime version recorded in the graph.

## Example graph instance

This is the `dust` element instance from [`dark-grain-study`](sample-project/dark-grain-study/scene.graph.json):

```json
{
  "id": "dust",
  "ref": "ELM-noise-grain",
  "version": "1.0.0",
  "props": {
    "backgroundColor": "#000000",
    "grainColor": "#ffffff",
    "sampleSize": 2,
    "threshold": 0.995,
    "opacity": 0.12,
    "seed": 1831565813,
    "offsetX": 0,
    "offsetY": 0
  }
}
```

The full graph also has `settings`, `links`, `timeline` and `output` fields. The animation clip and complete scene are in the linked sample file.
