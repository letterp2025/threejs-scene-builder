# Atomic nodes

Each `NODE-<domain>-<name>/node.json` defines an ID, version, description, example, limits, properties, inputs, outputs and implementation key.

- [Grain](NODE-texture-grain/node.json) generates a full frame texture from a fixed seed.
- [Noise mask](NODE-mask-noise/node.json) generates a grayscale layer with soft irregular patches. Use it as output to inspect the mask. Set the scale in output pixels. Coverage controls how much is revealed, from black at zero to white at one. Intermediate values depend on the seed, scale, detail and softness.
- [Composite](NODE-composite/node.json) mixes `foreground` over `background` in linear light. The foreground weight is opacity times the linear luminance of the `mask` layer. All three inputs accept any layer. An empty mask gives full coverage, an empty background uses the selected color, and an empty foreground leaves the background alone. Chain composites for more layers. The output is opaque.
- [Number](NODE-value-number/node.json) connects a scalar to numeric inputs.
- [Box](NODE-mesh-box/node.json) adds a lit mesh over an optional background.
- [Image](NODE-image-file/node.json) loads a local PNG or JPEG.

Register new implementation keys in `cli/catalog.js`, supply validation and evaluation in `cli/graph.js` and add layer creation and frame updates in `cli/browser/render.js`. Register new browser module files in `cli/render.js`. Declare numeric properties with bounds and units. Document defaults and port types. Give changed behavior a new version and update dependent manifests explicitly.
