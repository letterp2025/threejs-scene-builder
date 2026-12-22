# Three.js Scene Builder

Build a scene with the CLI or Tauri desktop editor. Both edit the same project-owned graph JSON. The shared runtime renders PNG stills, numbered frame sequences and silent H.264 MP4 video. [Video workflows](cli/README.md#video) need FFmpeg and FFprobe.

## Project status

This is an early-stage project. The CLI renderer and Tauri editor are implemented, while the graph format and reusable library are still evolving. The project currently runs from a checkout and is not published to npm. See [the evaluation](docs/EVALUATION.md) for current limitations.

## Get started

Use Node.js 22.12 or newer, npm and Edge or Chrome with WebGL 2. The desktop editor also needs Cargo, a Rust toolchain and native Tauri prerequisites (on Windows, MSVC build tools and WebView2). Run from the repository root.

```powershell
npm ci
node cli/main.js new sample-project/quickstart/scene.graph.json
node cli/main.js add sample-project/quickstart/scene.graph.json bg ELM-noise-grain
node cli/main.js preview sample-project/quickstart/scene.graph.json 0 still.png
node cli/main.js animate sample-project/quickstart/scene.graph.json flicker ANM-grain-flicker bg interval=3
node cli/main.js preview sample-project/quickstart/scene.graph.json 4 animated.png
npm run app -- sample-project/quickstart/scene.graph.json
```

Use a fresh path for `new`. Open an existing graph with the last command. Output paths resolve relative to the graph folder. Run `npm run app` without arguments to choose a blank scene, grain starter or existing project from **File**. The first desktop build compiles Rust dependencies.

## Where to work

- [Last Light](sample-project/last-light/README.md) builds a six-color pixel lighthouse from nodes. [The Unsent Letter](sample-project/unsent-letter/README.md) turns a PNG into an animated postcard. Follow its artwork setup on a fresh checkout. See [visual study findings](docs/TASKS/TASK-ORDER_VISUAL_SAMPLE_EXPLORATION.md#findings-and-priorities) for the next experiments.
- [User Guide](USER_GUIDE.md) explains project folders, graph JSON, library references, CLI rendering and desktop editing.
- [Node capabilities](docs/NODE_CAPABILITIES.md) maps supported properties to code and records the Orange Grain comparison. Open [Orange Grain](sample-project/orange-grain/scene.graph.json), [Film Wear](sample-project/film-wear/scene.graph.json), [Orbit](sample-project/orbit/scene.graph.json) or [Crystal](sample-project/crystal/scene.graph.json) with the desktop editor.
- [Three.js and Fusion study](docs/STUDY/THREEJS_AND_FUSION_PROCEDURAL_NODES.md) compares their roles and recommends a focused property and feature model for the procedural node system.
- [Node-based media builder future study](docs/STUDY/NODE_BASED_MEDIA_BUILDER_FUTURE.md) records the current Three.js rendering path and explores growing the system into a broader node-based video and animation editor with a CLI and possible audio support.
- [Video editing nodes task order](docs/TASKS/TASK-ORDER_VIDEO_EDITING_NODES.md) records timing, media adapters, export measurements and desktop checks.
- [Fusion node catalog and focus](docs/STUDY/FUSION_NODE_CATALOG_AND_FOCUS.md) lists documented Fusion 21.1 built-ins and Krokodove tools, with guidance on what to build, defer or skip.
- [Masked grain walkthrough](cli/README.md#grain-patches) builds soft patches of grain on black with three nodes or one reusable element.
- [CLI and graph format](cli/README.md) covers discovery, connections, editing and rendering.
- [Nodes](library/nodes/README.md) describe operations. [Elements](library/elements/README.md) combine them. [Animations](library/animations/README.md) drive exposed properties.
- [Desktop editor](gui/README.md) covers [resizing and detaching panels](gui/README.md#arrange-your-workspace), sidebar tabs, playback and PNG export.
- [CLI/runtime task order](docs/TASKS/TASK-ORDER_THREEJS_CLI.md), [scene graph node visuals task order](docs/TASKS/TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md), and [preview zoom and focus task order](docs/TASKS/TASK-ORDER_PREVIEW_ZOOM_FULLSCREEN.md) record implementation and follow-up. The [initial evaluation](docs/EVALUATION.md) records performance.

This repository owns the renderer and the canonical [noise grain element](library/elements/ELM-noise-grain/element.json). [Video Production System](https://github.com/letterp2025/video-production-system) owns video workflows. Keep production graphs, assets and outputs with the video project. VPS workbench integration remains separate.

## License

Repository-authored code and documentation are licensed under the [MIT License](LICENSE). Dependencies retain their own licenses.
