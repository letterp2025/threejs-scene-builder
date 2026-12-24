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

`validate` inspects reachable video sources, checks presentation timestamps and rejects unavailable samples. Export indexes unique reachable sources with up to four FFprobe scans in flight, retaining per-frame timestamp and dimension checks. `build FILE FRAME` shows the requested source time without decoding. For a rate of N/D, project frame F samples `sourceInSeconds + (F - startFrame) × D/N`. Time zero is the first presented picture. The last picture starting at or before that time wins, including variable frame rates. Numeric rates retain their decimal meaning. Enter an exact fraction for broadcast rates.

`export FILE FIRST LAST OUTPUT.mp4` includes both endpoints, starts output timestamps at zero and requires even dimensions. The receipt beside the movie records the source metadata, runtime, adapters and output settings. Preflight indexes the entire source. Reverse seeks restart decoding, so long sources can take time.

Range renders and video exports print stage and frame progress to stderr about once per second. The final result remains one JSON object on stdout. Press **Ctrl+C** to cancel after the current frame; the CLI removes the unfinished MP4 and exits with status 130. Outputs with a duration of at least 10 seconds also get a checkpointed `OUTPUT.performance.json` file next to the output. It records running, complete, failed or cancelled status, frame progress, elapsed time, average frame rate, estimated remaining time and phase timings. The regular render receipt includes a performance summary too. Media indexing is reported as a stage; its current synchronous FFprobe scan cannot report per-source progress while it runs.

### Reading export timings

Use `metrics` in the checkpoint file or `performance` in the receipt and CLI result. Both report cumulative milliseconds. `phaseMilliseconds.webglRender` measures the full Playwright call from Node. Its four parts appear alongside `phaseMilliseconds` in `webglRenderBreakdownMilliseconds`. Count the total only once when calculating frame cost.

| Field | What the timer covers |
| --- | --- |
| `renderPreparation` | Frame size and camera setup, composition clocks, creation of reachable layers on first use, picture conversion and marking textures for upload. |
| `graphDraw` | Graph traversal and Three.js draw calls, including render targets allocated and shaders set up during drawing. |
| `pngCapture` | Capturing the canvas with `toDataURL('image/png')` and extracting the base64 payload. |
| `browserBridgeAndSerialization` | Residual after subtracting the three browser durations from the full call. Includes plan and picture transfer, Playwright and browser dispatch, PNG serialization and return, and any unmeasured overhead. |

WebGL can queue GPU work. `graphDraw` measures the time the CPU spends making the calls. If capture waits for the GPU to finish, that wait appears in `pngCapture`. The residual cannot isolate transfer speed. The CLI subtracts unrounded durations and floors the residual at zero to handle clock precision differences. Reported parts can differ slightly from the total due to rounding.

For MP4 exports, `phaseMilliseconds.outputWrite` covers converting the returned PNG to a buffer and writing it to FFmpeg, including any wait for pipe capacity. FFmpeg encodes and muxes concurrently with the frame loop. `encodeAndVerify` covers the remaining work after the last write, output verification and the final rename.

MP4 export sends decoded video pictures to Chromium through a short-lived localhost RGBA transport by default. Set `THREEJS_EXPORT_PICTURE_TRANSPORT=base64` to use the reference transport for comparison. The performance report records the requested and selected transport, setup time, bytes and pictures served, and browser fetch wait. Fetch wait overlaps the `webglRender` call and is already included in that phase. If localhost transport setup fails, the export falls back to base64 and records why; an error while serving a frame fails the export. PNG sequence renders continue to use base64 in the browser call.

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

Create a composition in a scene with a shared `backplate`. Choose fresh instance IDs. This example publishes a text card and applies a transform to the whole card.

```powershell
node cli/main.js add $file buildA NODE-composition "name=Build card A"
node cli/main.js composition-settings $file buildA width=1920 height=1080 fps=30 duration=4
node cli/main.js add $file titleA NODE-text inside=buildA text=A
node cli/main.js add $file mixA NODE-composite inside=buildA
node cli/main.js connect $file backplate.layer mixA.background
node cli/main.js connect $file titleA.layer mixA.foreground
node cli/main.js composition-output $file buildA mixA.layer
node cli/main.js add $file finish NODE-transform
node cli/main.js connect $file buildA.layer finish.source
node cli/main.js output $file finish.layer
node cli/main.js composition-list $file
```

Connect to the inner destination to expose a typed composition input. Use `disconnect FILE mixA.background` to remove that mapping. Multiple consumers can use `buildA.layer`. Nest another composition with `inside=buildA`. Animation clips inherit the clock of their target.

Composition settings inherit the containing size, pixel aspect ratio, frame rate and frame count at insertion. Set `duration` in seconds or `frames` as an integer. The layer becomes transparent after its duration. Set `preserveResolutionWhenNested=false` to use the parent size or `preserveFrameRateWhenNested=false` to sample at parent times between local frames.

Use `composition-ungroup FILE buildA` to promote the contents and reconnect consumers. This removes the composition's sizing and timing. Expand and Collapse in the editor only change the canvas view.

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

The optional top-level `compositions` array defaults to empty. Each record shares its ID with a `NODE-composition` instance and stores direct `members`, exposed `inputs`, an inner `output`, local `settings` and an optional `parentId`. Older group records upgrade in memory on read and are saved on the next edit. All instances retain flat, unique IDs.

- `runtime` pins builder and Three.js versions. Definitions resolve by exact `ref` and `version` after compatible upgrades. Reading a 1.0.0 composite, grain or noise mask fills only its new 1.1.0 controls in memory. A successful edit persists the upgraded graph. Defaults preserve Normal in linear light, full threshold softness, unit stretch and seven noise octaves. Restore a matching checkout for other unsupported versions.
- `settings` stores width, height, fps and frame count. Valid indices run from zero through frames minus one. Time in seconds equals frame divided by fps.
- `nodes` contains instances with unique `id`, stable definition `ref`, `version` and explicit `props`. IDs start with a letter followed by letters, digits, underscores or hyphens. An image node accepts a PNG or JPEG below the graph directory, for example `file=assets/plate.png`. A [video source](#video) is transparent outside `[startFrame, startFrame + durationFrames)`. Omit duration on add to fill the remaining project frames.
- `links` stores pairs such as `{"from":"bg.layer","to":"subject.background"}`. Connect matching types. A port has one writer and the graph must be acyclic.
- `timeline` contains animation instances with a `target` instance ID. See [track rules](../library/animations/README.md). `output` selects one layer. Drafts may have no output.
- `highlights` contains optional named groups such as `{"id":"title-reveal","name":"Title reveal","members":["title","fade"]}`. `description` is optional. New graphs contain an empty array; reading an older graph without it supplies an empty array in memory. Each member must name an existing node or timeline instance. Highlights affect only the editor view.
- [Catalog](catalog.js) derives schemas from trusted manifests. [Graph evaluation](graph.js) expands elements and resolves dependencies. [Rendering](render.js) fulfills local browser module requests in memory. If a render fails, check the browser path, WebGL 2 support, image decoding and output dimensions. The tool needs no persistent server or per-scene script.
