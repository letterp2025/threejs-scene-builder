# Fusion Node Catalog and Focus

**Snapshot:** Fusion 21.1 / DaVinci Resolve 21 reference materials, checked 2026-12-19.

**Purpose:** Inventory the documented Fusion toolset and decide which capabilities are good candidates for the Three.js Scene Builder.

## What “complete list” means here

This document lists the built-in Fusion tools documented in Blackmagic Design's Fusion 21.1 Reference Manual, including the Krokodove tools documented for Resolve 21. It does not claim to enumerate every tool that might appear in a particular installation. The Effects Library also displays Resolve FX, third-party OpenFX plug-ins, user-installed macros/templates and LUT files. Those vary by Resolve edition, version, operating system and installed extensions. The installed Effects Library is the definitive inventory for a specific machine. [Fusion Effects Library and categories](https://documents.blackmagicdesign.com/UserManuals/FusionManual.pdf?_v=1788850811000#page=119)

Some nodes and workflows are marked Studio-only in Blackmagic's reference. Fusion versions before Resolve 21 will also have a different inventory; Krokodove was integrated into the Fusion toolset for Resolve 21. [Resolve 21 Krokodove overview](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_21_New_Features_Guide.pdf?_v=1776322810000#page=108)

## Recommendation at a glance

The Scene Builder is for quickly creating procedural visuals and handing finished frames or sequences to the video project. It does not need to reproduce every footage repair, tracking, color-finishing or stereo tool in Fusion.

| Priority | Good candidates | Why |
|---|---|---|
| **Focus first** | Generators, noise and grain, masks, shape and text, transforms, merges/composites with the complete documented Fusion Merge Apply Mode set, simple color controls, blur/glow, film scratches | These directly create or shape reusable backgrounds, overlays, titles and motion graphics. Treat static node controls and animation editing as separate capabilities. |
| **Focus next** | Particles, 3D camera/geometry/material/light/texture basics, model import, selected Krokodove pattern tools | These unlock falling flakes, dust, 3D scenes and more elaborate procedural visuals. They are valuable but need more renderer and UI work. |
| **Add when a real project needs them** | Keying, advanced color management, advanced warps, optical flow, tracking, paint/roto, deep images, USD, stereo and VR | These solve specialized footage or delivery problems and need their own data model, algorithms or interaction design. |
| **Skip for now** | Fusion-only media pipeline, metadata plumbing, deep compositing, stereo/VR workflows, tracking/repair tools, arbitrary third-party plug-in compatibility | Resolve/Fusion already handles these well. Rebuilding them would pull effort away from the procedural visual library. |

These priorities are a recommendation for this project, not a statement that the deferred tools are unimportant in professional compositing.

For merge/composite work, prioritize the complete documented **Apply Mode** (pixel blend mode) list, beginning with Soft Light because it is used by the Orange Grain reference composition. Fusion's separate Merge **Operation** choices (Over, In, Held Out, Atop and XOr), additive/subtractive compositing, Z-depth merging and foreground sizing are not part of that blend-mode list and can be considered separately. General BezierSpline/keyframe editing is not part of this node-priority decision; see [Three.js and Fusion Procedural Nodes](THREEJS_AND_FUSION_PROCEDURAL_NODES.md#priority-decision-fusion-style-merge-modes-before-spline-editing).

## Documented built-in Fusion tools

Names below follow the Fusion 21.1 Reference Manual's tool-reference chapters. Common controls, chapter headings and node modifiers are called out separately rather than counted as standalone image tools. [Manual contents and tool-reference chapters](https://documents.blackmagicdesign.com/UserManuals/FusionManual.pdf?_v=1788850811000#page=4)

### 3D scene tools

**3D nodes — Focus next:** Alembic Mesh 3D, Bender 3D, Camera 3D, Cube 3D, Custom Vertex 3D, Displace 3D, Duplicate 3D, Extrude 3D, FBX Exporter 3D, FBX Mesh 3D, Fog 3D, Image Plane 3D, Locator 3D, Merge 3D, Override 3D, Point Cloud 3D, Projector 3D, Renderer3D, Replace Material 3D, Replace Normals 3D, Replicate 3D, Ribbon 3D, Shape 3D, Soft Clip, Spherical Camera, Text 3D, Transform 3D, Triangulate 3D, UV Map 3D, Weld 3D.

**3D lights — Focus next:** Ambient Light, Directional Light, DomeLight, Point Light, Spot Light.

**3D materials — Focus next:** Blinn, Channel Boolean, Cook Torrance, Material Merge 3D, OpenPBR, Phong, Reflect, Stereo Mix, Ward.

**3D textures — Focus next:** Bump Map, Catcher, CubeMap, Falloff, Fast Noise Texture, Gradient 3D, ReliefMap, Sphere Map, Texture 2D, Texture Transform.

**USD — Later, if asset interchange requires it:** uCamera, uCatcher, uDuplicate, uExport, uImage Plane, uLoader, uMaterialX, uMerge, uProjector, uRenderer, uReplaceMaterial, uShape, uSwitch, uTransform, uVariant, uVisibility, uVolume, uCylinder Light, uDisk Light, uDistant Light, uDome Light, uRectangle Light, uSphere Light, uNormalMap, uShader, uTexture, uTextureTransform.

### 2D image and compositing tools

**Generators — Focus first:** Background, Day Sky, Fast Noise, Mandelbrot, MultiText, OGrafLoader, Plasma, Text+. Text+ also has built-in modifiers: Character Level Styling, Comp Name, Follower, Text Scramble, Text Timer and Time Code.

**Compositing — Focus first:** Dissolve, Merge, MultiMerge.

**Masks — Focus first:** Bitmap Mask, B-Spline Mask, Ellipse Mask, Mask Paint, MultiPoly, Polygon Mask, Ranges Mask, Rectangle Mask, Triangle Mask, Wand Mask.

**Transform — Focus first:** Camera Shake, Crop, DVE, Letterbox, Planar Transform, Resize, Scale, Transform.

**Blur — Focus first, selective set:** Blur, Defocus, Directional Blur, Glow, Sharpen, Soft Glow, Unsharp Mask, Vari Blur, Vector Motion Blur.

**Color — Select core controls first; advanced color workflows later:** ACESTransform, Chromatic Adaptation, Color Space Transform, Gamut Limiter, Gamut Mapping, Chromatic Aberration Removal, Auto Gain, Brightness Contrast, Channel Booleans, Color Corrector, Color Curves, Color Gain, Color Matrix, Color Space, Copy Aux, Gamut, Hue Curves, OCIO CDL Transform, OCIO Color Space, OCIO Display, OCIO File Transform, Set Canvas Color, White Balance.

**Film — Selective:** Cineon Log, Film Grain, Grain, Light Trim, Remove Noise. Grain is directly relevant; denoising and film/color pipeline tools can wait until the project needs to process source footage.

**Effects — Selective:** Duplicate, Highlight, Hot Spot, Object Removal, Pseudo Color, Rays, Shadow, Trails, TV. Light rays, highlights and trails can become useful visual elements; object removal is footage repair and should remain out of the early scope.

**Filters — Later/selective:** Create Bump Map, CreateReliefMap, Custom Filter, Erode Dilate Node, Filter Node, Rank Filter Node.

**Warp — Later/selective:** Coordinate Space, Corner Positioner, Dent, Displace, Drip, Grid Warp, Lens Distort, Perspective Positioner, Vector Distortion, Vortex.

**LUT — Basic color transforms can be useful; full LUT authoring is later:** File LUT, LUT Cube Analyzer, LUT Cube Apply, LUT Cube Creator.

**Matte — Use a small subset if compositing footage becomes a goal:** Alpha Divide, Alpha Multiply, Chroma Keyer, Clean Plate, Cryptomatte (Studio version), Delta Keyer, Depth Map, Difference Keyer, Luma Keyer, Magic Mask, Matte Control, Primatte, Relight, Ultra Keyer.

**Layer — Later, for multilayer or auxiliary-channel workflows:** Layer Muxer, Layer Regex, Layer Remover, Swizzler.

### Auxiliary and deep image tools

**Deep Image — Skip for now (Studio-only toolset):** dColorCorrector, dCrop, Deep to Image, Deep to Points, dHoldout, dMerge, dRecolor, dResize, dTransform, Image to Deep.

**Deep Pixel — Later:** Ambient Occlusion (SSAO), Depth Blur, Fog, Shader, Texture. These operate on depth and other auxiliary image channels.

### Motion and particles

**Particles — Focus next:** pAvoid, pBounce, pChangeStyle, pCustom, pCustomForce, pDirectionalForce, pEmitter, pFlock, pFollow, pFriction, pGradientForce, pImage Emitter, pKill, pMerge, pPoint Force, pRender, pSpawn, pTangent Force, pTurbulence, pVortex.

**Optical Flow — Skip for now:** Optical Flow, Repair Frame, Smooth Motion, Tween, Vector Denoise, Vector Transform, Vector Warp, Vector Warping Toolset (Studio version). These analyze or reconstruct motion across source frames, so they are a different problem from generating procedural motion.

**Tracking — Skip for now:** Camera Tracker, Planar Tracker Node, Surface Tracker, Tracker. They require user footage and analysis/tracking state.

**Stereo — Skip for now:** Anaglyph, Combiner, Disparity, Disparity To Z, Global Align, New Eye, Splitter, Stereo Align, Z To Disparity.

**VR — Skip for now:** Immersive Patcher, Lat Long Patcher, PanoMap, Spherical Camera, Spherical Stabilizer.

**Position/depth — Later:** Volume Fog, Volume Mask, Z to World Pos.

### Other documented tools

**I/O — Focus first:** Loader Node, MediaIn Node, MediaOut Node, Saver Node. For our initial library, image input and still/sequence output cover the core handoff.

**Shape — Focus first:** sBoolean, sBSpline, sChangeStyle, sDuplicate, sEllipse, sExpand, sGrid, sJitter, sMerge, sNGon, sOutline, sPolygon, sRectangle, sRender, sStar, sText, sTransform.

**Paint — Skip for now:** Paint. Painting and retouching need direct brush, stroke and point-editing interactions beyond the current graph Inspector.

**Matte/metadata/data utility — Mostly skip for now:** Copy Metadata, Set Metadata, Set Timecode; Auto Domain, Change Depth, Custom Tool, Fields, Frame Average, Keyframe Stretcher, Run Command, Set Domain, SpeedWarp, Switch, Time Speed, Time Stretcher, Wireless Link; External Matte Saver (Resolve Connect).

**Flow organization — Useful editor ideas, not visual operations:** Sticky Note, Underlay, Groups, Macro, Pipe Router. Our elements already serve as reusable compositions; richer groups and annotation can be considered as graph-editor features.

**Position-independent extension systems:** Fuses is Fusion's custom tool mechanism, not a single visual node. Krokodove is a separate, now-integrated tool family and is inventoried below.

The manual also documents shared node controls, Paint modifiers and other modifiers. These modify a node or parameter and are not standalone image-processing nodes, so they are not mixed into the inventory above.

## Krokodove tools documented for Resolve 21

Krokodove adds many focused graphic, shape, region and image-processing operations. The Fusion 21.1 manual and Resolve 21 feature guide include these names. They are included in the inventory, but their presence does not mean we should reproduce the entire suite. [Krokodove reference chapter](https://documents.blackmagicdesign.com/UserManuals/FusionManual.pdf?_v=1788850811000#page=1202), [Resolve 21 Krokodove tool list](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_21_New_Features_Guide.pdf?_v=1776322810000#page=108)

| Krokodove group | Documented tools | Recommendation |
|---|---|---|
| 3D | Mapped Duplicate 3D, Fold Create 3D, Heightfield Create 3D, Tube Create 3D | Focus Mapped Duplicate and Heightfield only when procedural 3D forms are needed. |
| Image tools | Bounding Box, Color Map, Connect, Dither, Extend, Fragments, Grow, Grow Color, Microwaves, Pack, Painterly, Rasterize, Time Mapper, Worm | Strong source of procedural pattern ideas. Start with Generate, Dither, Rasterize, Lines, Pattern, Shapes and Microwaves. |
| Image color | Invert, Match Color, Recolor, Replace Color, Threshold | Select basic recolor/threshold behavior if it supports a visual effect; skip footage matching initially. |
| Image create | Blobs, Generate, Lines, Pattern, Shapes | Focus first: these create procedural plates and graphic patterns directly. |
| Image pixel | Average, Bevel, Channel Shifter, Clean Edges, Deflicker, Duplicate, Extrude, Noise, Plastic, Positioner, Push, Rest, Seamless, Seamless Loop, Sort | Select Noise, Channel Shifter, Duplicate and Seamless Loop for visual experiments; defer temporal repair and specialized pixel processing. |
| Image position | Contour | Later; useful for edge-derived lines, but specialized. |
| Image vector | Vector Visualisation | Skip for now; mainly a diagnostic view for motion vectors. |
| Image warp | Bend, Directional Scale, Kaleidoscope, Mirror, Offset, Radial, Relative Transform, Segment Transform, Shear, Shuffle, Spherize, Stretch, Warped Transform | Select Mirror, Kaleidoscope, Offset and a simple displacement effect; leave the full warp set for later. |
| Shape tools | sExtrude, sKill, sOffset, sResample, sRestyle, sRound, sSmooth, sTriangulate, sWriteOn | Useful after vector shapes work; sWriteOn and sExtrude are especially relevant to animated graphics. |
| Shape create | sPrimitiveCreate, sSpiral Create, sTrace Create | Focus if the library needs procedural vector sources or shape-to-line conversion. |
| Region tools | rCube, rMerge, rModify, rNoise, rPlane, rSphere, rTransform | Later; a separate 2D/3D region-mask system would need typed inputs and clear Inspector controls. |
| Modifiers | Beat, Color Switcher, Random | Random is a good procedural control idea; Beat depends on audio-synced workflows. |
| Text modifiers | Formula, From File, Juggle, Write | Select Write for a title reveal; defer formula-driven text and character scrambling. |

## Why some categories should wait

| Defer | Case for skipping it in the early builder |
|---|---|
| Tracking, keying, roto and paint | These are built around footage, tracked points, hand-drawn paths and interactive correction. They need dedicated interaction and state, not only JSON property fields. Use Fusion for those shots. |
| Optical flow and temporal repair | These analyze multiple source frames and need motion estimation, caching and quality controls. Our immediate goal is deterministic procedural layers rendered at requested frame numbers. |
| Deep images and auxiliary data | These use deep samples or specialized channels rather than a single ordinary RGBA layer. They would change the graph's data model and renderer. |
| Stereo, VR and immersive projection | These require specialized cameras, output layouts, viewers and delivery decisions that do not help standard overlays and backgrounds. |
| Broad USD/deep compositing support | Important for larger CG pipelines, but not needed to test grain, scratches, titles, simple particles or imported meshes. Start with one model interchange format when a real asset needs it. |
| Metadata, Resolve Connect and generic command tools | These support Resolve project integration, data plumbing or application automation rather than creating the visual itself. Keep them outside the core visual library. |
| Every blur/color/warp variant | Many tools overlap. Implement the few operations users can distinguish in a reference comparison, then package useful combinations as elements. Avoid an Inspector full of redundant controls. |

The goal is not to shrink the design ambition. It is to avoid rebuilding Fusion's footage-specific workstation while the procedural scene builder is still proving its most valuable visual operations.

## What this means for our library and Inspector

1. Keep each `NODE` focused on one operation with typed inputs and a coherent property set.
2. Combine nodes into `ELM` entries when they make a useful preset or provide a better user-facing control surface.
3. Put common controls in the Inspector first and move technical options into named advanced groups as needed.
4. Add a new renderer implementation only when a desired effect is not covered by current shared code. Changing values should remain graph-data editing, not per-scene code generation.
5. Use one effect family at a time and judge it by actual rendered examples. For the current project, prioritize the composite node's full blend-mode selection first, validate it against the Orange Grain composition, then refine procedural grain/masks, add scratches, vector shapes/text and transforms, and move on to particles and common 3D scene controls.

## Sources

- Blackmagic Design, [Fusion 21.1 Reference Manual](https://documents.blackmagicdesign.com/UserManuals/FusionManual.pdf?_v=1788850811000), especially the Effects Library description and Fusion Page Effects tool-reference chapters.
- Blackmagic Design, [DaVinci Resolve 21 New Features Guide](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_21_New_Features_Guide.pdf?_v=1776322810000), Fusion section, pages 108–111.
- The inventory is a versioned research snapshot. Verify the installed Effects Library before treating it as a promise that a node exists in another Resolve/Fusion release or edition.
