# Atomic nodes

Each `NODE-<domain>-<name>/node.json` defines an ID, version, description, example, limits, properties, inputs, outputs and implementation key.

- [Grain](NODE-texture-grain/node.json) generates a full frame texture from a fixed seed.
- [Number](NODE-value-number/node.json) connects a scalar to numeric inputs.
- [Box](NODE-mesh-box/node.json) adds a lit mesh over an optional background.
- [Image](NODE-image-file/node.json) loads a local PNG or JPEG.

Register new implementation keys in `cli/catalog.js`, supply validation and evaluation in `cli/graph.js` and add layer creation and frame updates in `cli/browser/render.js`. Declare numeric properties with bounds and units. Document defaults and port types. Give changed behavior a new version and update dependent manifests explicitly.
