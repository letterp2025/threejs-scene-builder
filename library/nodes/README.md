# Atomic nodes

Each `NODE-<domain>-<name>/node.json` defines an ID, version, description, example, limits, properties, inputs, outputs and implementation key.

- [Grain](NODE-texture-grain/node.json) generates a full frame texture from a fixed seed.
- [Noise mask](NODE-mask-noise/node.json) generates a grayscale layer with soft irregular patches. Use it as output to inspect the mask. Set the scale in output pixels. Coverage controls how much is revealed, from black at zero to white at one. Intermediate values depend on the seed, scale, detail and softness.
- [Composite](NODE-composite/node.json) combines two layers using 26 blend modes in linear light or sRGB. Opacity and linear mask luminance control the effect. The output is opaque.
- [Number](NODE-value-number/node.json) connects a scalar to numeric inputs.
- [Box](NODE-mesh-box/node.json) adds a lit mesh over an optional background.
- [Image](NODE-image-file/node.json) loads a local PNG or JPEG.
- [Video source](NODE-video-source/node.json) declares a project-frame interval and source in point. Frame decoding is added in a later implementation phase.

See the [full node and property matrix](../../docs/NODE_CAPABILITIES.md) for generators, shapes, text, post-processing, particle and 3D nodes, the supported types and the corresponding code.

Register new implementation keys in `cli/catalog.js`, supply validation and evaluation in `cli/graph.js` and add layer creation and frame updates in `cli/browser/render.js`. Register new browser module files in `cli/render.js`. Declare numeric properties with bounds and units. Document defaults and port types. Give changed behavior a new version and update dependent manifests explicitly.
