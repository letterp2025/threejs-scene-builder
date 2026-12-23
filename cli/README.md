# CLI and Runtime

Run `npm ci` from the checkout, then use `node cli/main.js` or `npm run --silent cli --`. The package declares the bin name `threejs-cli`. Run `help` to discover commands. Local CLI edits work without a browser. For rendering, install Chrome or Edge or set `THREEJS_BROWSER` to the path of a Chromium executable with WebGL 2.

## Author and revise

```powershell
node cli/main.js list
node cli/main.js search grain
node cli/main.js inspect ELM-noise-grain
node cli/main.js inspect-media sample-project/demo/assets/shot.mp4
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
node cli/main.js animate sample-project/demo/scene.graph.json fade ANM-opacity merge start=30 duration=60 dOpacity=-1
node cli/main.js build sample-project/demo/scene.graph.json 45
node cli/main.js preview sample-project/demo/scene.graph.json 45 revised.png
node cli/main.js render sample-project/demo/scene.graph.json 0 119 frames
```

Paths passed after a frame resolve relative to the graph unless absolute. Saved renders resolve relative to the graph folder. Put them in a dedicated directory to keep generated files separate from the graph. Existing same-named frames and receipts are replaced. `render` includes both endpoints and writes six-digit PNG names. `preview FILE [FRAME] [OUTPUT.png]` defaults to frame zero and `preview.png`. `snapshot FILE [FRAME]` returns base64 PNG data in memory. `playback FILE` prepares the desktop editor’s base plan with animation bindings and inline image assets. The editor samples the plan at the requested frame using [shared motion code](browser/motion.js). Keep playback plans transient because they include project media. PNG receipts record the graph, first frame plan, browser version and frame interval. Keep the original assets available.

`inspect-media SOURCE` reports normalized video, audio, timing, color and container metadata. It uses `ffprobe` from `PATH`, or the executable named by `THREEJS_FFPROBE`. It does not add media metadata or backend details to graph JSON.

## Video

Use local SDR H.264 MP4 footage beneath the graph folder. Install FFmpeg and FFprobe on `PATH` or set `THREEJS_FFMPEG` and `THREEJS_FFPROBE` to executable paths. Run `media-capabilities` to inspect the build. The initial profile uses software decoding, libx264 and MP4. Source audio is reported and omitted.

```powershell
node cli/main.js new scene.graph.json width=1280 height=720 fps=30000/1001 frames=90
node cli/main.js add scene.graph.json shot NODE-video-source file=assets/shot.mp4 startFrame=0 sourceInSeconds=1 durationFrames=90
node cli/main.js validate scene.graph.json
node cli/main.js export scene.graph.json 0 89 render.mp4
```

`validate` inspects reachable video sources, checks presentation timestamps and rejects unavailable samples. `build FILE FRAME` shows the requested source time without decoding. For a rate of N/D, project frame F samples `sourceInSeconds + (F - startFrame) × D/N`. Time zero is the first presented picture. The last picture starting at or before that time wins, including variable frame rates. Numeric rates retain their decimal meaning. Enter an exact fraction for broadcast rates.

`export FILE FIRST LAST OUTPUT.mp4` includes both endpoints, starts output timestamps at zero and requires even dimensions. The receipt beside the movie records the source metadata, runtime, adapters and output settings. Preflight indexes the entire source. Reverse seeks restart decoding, so long sources can take time.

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
| `unpack FILE dust` | Replace one element with its editable nodes, preserving links, output and compatible clips |
| `set FILE pulse interval=4 depth=0.2` | Edit an animation instance |
| `remove FILE ID` | Remove an instance, its links and any attached clips |
| `validate FILE` | Require a valid output and resolve the graph at frame zero |
| `build FILE FRAME` | Return an evaluated plan without launching a browser |

Success writes a JSON object with `ok: true` to stdout. Errors return exit code 1 and JSON on stderr. For example, if `bg/field.sampleSize` cannot divide the dimensions, set a common divisor on `bg`. Invalid edits fail before replacing the graph. Use one writer per graph.

## Highlights and suggestions

Name a set of graph instance IDs to explain a construction in the editor:

```powershell
node cli/main.js highlight-add scene.graph.json title-reveal "Title reveal" title fade
node cli/main.js highlight-list scene.graph.json
node cli/main.js highlight-update scene.graph.json title-reveal "Title reveal" "How the title appears" title fade
node cli/main.js highlight-member scene.graph.json title-reveal add backdrop
node cli/main.js highlight-member scene.graph.json title-reveal remove backdrop
node cli/main.js highlight-remove scene.graph.json title-reveal
```

`highlight-set FILE ID name=... description=...` edits labels without changing members. `highlight-members FILE ID MEMBER...` replaces the member list. Members can be node, element, or animation instance IDs. Removing an instance removes it from its highlights; empty highlights are removed. Unpacking an element replaces its membership with the child node IDs.

`highlight-create FILE ID NAME DESCRIPTION MEMBER...` saves a name, description, and members in one edit. The desktop form uses this command; `highlight-add` is the shorter command when no description is needed.

`patterns` lists curated structures from the [shared pattern catalog](../library/patterns/README.md). `suggest FILE` reports complete and partial matches with evidence and a proposed CLI action. Suggestions use library references, connections, and animation targets; they do not modify the graph. Project highlights stay in the owning graph and do not automatically enter the shared catalog.

## Compositions

Use the existing scene file in place of `$file`. In a scene where `backplate` feeds all three cards, the proposal for the A lesson leaves it shared. Review the returned `members` and `shared` lists before creating the group.

```powershell
node cli/main.js composition-propose $file build-card-a
node cli/main.js composition-create $file buildA "Build card A" cardA.layer letterA cardA
node cli/main.js composition-list $file
node cli/main.js add $file finish NODE-transform scale=1.1
node cli/main.js connect $file cardA.layer finish.source
node cli/main.js composition-update $file buildA "Finished A" finish.layer letterA cardA finish
node cli/main.js composition-create $file title "Letter" letterA.layer parent=buildA letterA
node cli/main.js composition-ungroup $file title
node cli/main.js composition-ungroup $file buildA
```

- `composition-create FILE ID NAME OUTPUT [parent=ID] MEMBER...` accepts real instance IDs and existing sibling compositions written as `"@groupId"`. A child can take direct members from its parent. To wrap an existing group, use its published layer and include its quoted group token.
- `composition-update FILE ID NAME OUTPUT MEMBER...` replaces the name, finished layer and complete direct membership, including any child group tokens to retain. Omitted entries move up one level. Changing the layer moves external consumers, enclosing results and scene output that used the previous result to the new endpoint. Links feeding the new effect remain intact.
- `composition-ungroup FILE ID` promotes the contents one level. `composition-list FILE` and `composition-propose FILE HIGHLIGHT` are read-only. Clips follow their target. Use real node IDs for links, properties, output selection and animations.

Each composition publishes one layer to any number of consumers. An additional internal output feeding another branch must stay outside the group. Inputs are derived from the real incoming links. Invalid edits fail before the file is replaced.

## Blend and filter a layer

```powershell
$file = 'sample-project/my-film/scene.graph.json'
node cli/main.js new $file
node cli/main.js add $file base NODE-background "color=#fe5504"
node cli/main.js add $file wear ELM-aged-film count=24
node cli/main.js add $file merge NODE-composite blendMode=screen opacity=0.6
node cli/main.js connect $file base.layer merge.background
node cli/main.js connect $file wear.layer merge.foreground
node cli/main.js output $file merge.layer
node cli/main.js preview $file 0 screen.png
node cli/main.js set $file merge blendMode=soft-light blendSpace=srgb
node cli/main.js preview $file 0 soft-light.png
```

Use `inspect NODE-composite` for all 26 mode IDs. Filters take a layer at `source`. A material accepts a layer at `texture`. Camera, light and material outputs connect to matching inputs on the primitive or OBJ mesh. See the [property matrix](../docs/NODE_CAPABILITIES.md).

## Graph schema 1

The optional top-level `compositions` array defaults to empty. For example, `{"id":"buildA","name":"Build card A","members":["letterA","cardA"],"output":"cardA.layer"}` groups two instances. Each node or element can have one direct owner. A nested record adds `parentId` pointing to another composition. Its parent may publish its layer. Composition IDs are unique within the array. Nodes, links, clips and highlights stay flat. Fold state belongs to the editor session.

- `runtime` pins builder and Three.js versions. Definitions resolve by exact `ref` and `version` after compatible upgrades. Reading a 1.0.0 composite, grain or noise mask fills only its new 1.1.0 controls in memory. A successful edit persists the upgraded graph. Defaults preserve Normal in linear light, full threshold softness, unit stretch and seven noise octaves. Restore a matching checkout for other unsupported versions.
- `settings` stores width, height, fps and frame count. Valid indices run from zero through frames minus one. Time in seconds equals frame divided by fps.
- `nodes` contains instances with unique `id`, stable definition `ref`, `version` and explicit `props`. IDs start with a letter followed by letters, digits, underscores or hyphens. An image node accepts a PNG or JPEG below the graph directory, for example `file=assets/plate.png`. A [video source](#video) is transparent outside `[startFrame, startFrame + durationFrames)`. Omit duration on add to fill the remaining project frames.
- `links` stores pairs such as `{"from":"bg.layer","to":"subject.background"}`. Connect matching types. A port has one writer and the graph must be acyclic.
- `timeline` contains animation instances with a `target` instance ID. See [track rules](../library/animations/README.md). `output` selects one layer. Drafts may have no output.
- `highlights` contains optional named groups such as `{"id":"title-reveal","name":"Title reveal","members":["title","fade"]}`. `description` is optional. New graphs contain an empty array; reading an older graph without it supplies an empty array in memory. Each member must name an existing node or timeline instance. Highlights affect only the editor view.
- [Catalog](catalog.js) derives schemas from trusted manifests. [Graph evaluation](graph.js) expands elements and resolves dependencies. [Rendering](render.js) fulfills local browser module requests in memory. If a render fails, check the browser path, WebGL 2 support, image decoding and output dimensions. The tool needs no persistent server or per-scene script.
