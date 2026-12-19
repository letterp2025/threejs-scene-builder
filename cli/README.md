# CLI and Runtime

Run `npm ci` from the checkout, then use `node cli/main.js` or `npm run --silent cli --`. The package declares the bin name `threejs-cli`. Run `help` to discover commands. Local CLI edits work without a browser. For rendering, install Chrome or Edge or set `THREEJS_BROWSER` to the path of a Chromium executable with WebGL 2.

## Author and revise

```powershell
node cli/main.js list
node cli/main.js search grain
node cli/main.js inspect ELM-noise-grain
node cli/main.js new sample-project/demo/scene.graph.json width=1920 height=1080 frames=120 fps=30
node cli/main.js add sample-project/demo/scene.graph.json bg ELM-noise-grain
node cli/main.js validate sample-project/demo/scene.graph.json
node cli/main.js preview sample-project/demo/scene.graph.json 0 still.png
node cli/main.js set sample-project/demo/scene.graph.json bg opacity=0.035 "grainColor=#ffffff"
node cli/main.js animate sample-project/demo/scene.graph.json pulse ANM-grain-flicker bg start=0 duration=120 interval=3
node cli/main.js add sample-project/demo/scene.graph.json subject NODE-mesh-box
node cli/main.js connect sample-project/demo/scene.graph.json bg.layer subject.background
node cli/main.js output sample-project/demo/scene.graph.json subject.layer
node cli/main.js animate sample-project/demo/scene.graph.json turn ANM-rotate subject degrees=180
node cli/main.js build sample-project/demo/scene.graph.json 45
node cli/main.js preview sample-project/demo/scene.graph.json 45 revised.png
node cli/main.js render sample-project/demo/scene.graph.json 0 119 frames
```

Paths passed after a frame resolve relative to the graph unless absolute. Saved renders resolve relative to the graph folder. Put them in a dedicated directory to keep generated files separate from the graph. Existing same-named frames and receipts are replaced. `render` includes both endpoints and writes six-digit PNG names. `preview FILE [FRAME] [OUTPUT.png]` defaults to frame zero and `preview.png`. `snapshot FILE [FRAME]` returns base64 PNG data in memory. `playback FILE` prepares the desktop editor’s base plan with animation bindings and inline image assets. The editor samples the plan at the requested frame using [shared motion code](browser/motion.js). Keep playback plans transient because they include project media. PNG receipts record the graph, first frame plan, browser version and frame interval. Keep the original assets available.

## Grain patches

For a still, add one element to a new scene. It has no animation until you add a clip.

```powershell
$file = 'sample-project/patch-study/scene.graph.json'
node cli/main.js new $file
node cli/main.js add $file dust ELM-grain-patches
node cli/main.js preview $file 0 still.png
node cli/main.js set $file dust threshold=0.93 opacity=0.37 scale=215 coverage=0.31 softness=0.155 detail=0.62 maskSeed=79
node cli/main.js preview $file 0 sparse.png
```

For separate cards in the editor, build the same initial look with three nodes. The compositor supplies the black background. You can route another layer into `blend.background` later.

```powershell
$file = 'sample-project/grain-patches-editor/scene.graph.json'
node cli/main.js new $file
node cli/main.js add $file grain NODE-texture-grain sampleSize=2 threshold=0.79 opacity=0.18
node cli/main.js add $file patches NODE-mask-noise
node cli/main.js add $file blend NODE-composite
node cli/main.js connect $file grain.layer blend.foreground
node cli/main.js connect $file patches.layer blend.mask
node cli/main.js output $file patches.layer
node cli/main.js preview $file 0 mask.png
node cli/main.js output $file blend.layer
node cli/main.js preview $file 0 still.png
npm run app -- $file
```

In Inspector, select **patches** to change coverage, scale, softness or seed. Select **grain** to change speckle size, threshold or opacity. Select **blend** to wire inputs. **Use as output** on any card previews that layer and changes the saved output. Set **blend** as output again before exporting the finished image.

## Edit operations

| Operation after the command name | Effect |
|---|---|
| `read FILE` | Inspect a draft, including nodes, links and timeline |
| `settings FILE frames=240 fps=24` | Change output settings. Existing clip lengths stay explicit |
| `add FILE amount NODE-value-number value=0.1` | Add a numeric control |
| `connect FILE amount.value bg.opacity` | Override a numeric property. Remove any animation writing it first |
| `disconnect FILE bg.opacity` | Restore the saved local value |
| `set FILE pulse interval=4 depth=0.2` | Edit an animation instance |
| `remove FILE ID` | Remove an instance, its links and any attached clips |
| `validate FILE` | Require a valid output and resolve the graph at frame zero |
| `build FILE FRAME` | Return an evaluated plan without launching a browser |

Success writes a JSON object with `ok: true` to stdout. Errors return exit code 1 and JSON on stderr. For example, if `bg/field.sampleSize` cannot divide the dimensions, set a common divisor on `bg`. Invalid edits fail before replacing the graph. Use one writer per graph.

## Graph schema 1

- `runtime` pins builder and Three.js versions. Definitions resolve by exact `ref` and `version` from the checkout. Restore the matching release for older graphs.
- `settings` stores width, height, fps and frame count. Valid indices run from zero through frames minus one. Time in seconds equals frame divided by fps.
- `nodes` contains instances with unique `id`, stable definition `ref`, `version` and explicit `props`. IDs start with a letter followed by letters, digits, underscores or hyphens. A file node accepts a PNG or JPEG below the graph directory, for example `file=assets/plate.png`.
- `links` stores pairs such as `{"from":"bg.layer","to":"subject.background"}`. Connect matching types. A port has one writer and the graph must be acyclic.
- `timeline` contains animation instances with a `target` instance ID. See [track rules](../library/animations/README.md). `output` selects one layer. Drafts may have no output.
- [Catalog](catalog.js) derives schemas from trusted manifests. [Graph evaluation](graph.js) expands elements and resolves dependencies. [Rendering](render.js) fulfills local browser module requests in memory. If a render fails, check the browser path, WebGL 2 support, image decoding and output dimensions. The tool needs no persistent server or per-scene script.
