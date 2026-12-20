# Task Order: Visual Sample and Reference Exploration

- **Task ID:** THREEJS-EXPLORATION-001
- **Status:** First exploration complete. Shared changes proposed separately.
- **Last updated:** 2026-12-19

## Objective

Use small, complete visual projects to learn what the current node system can make, find useful node combinations, and expose specific gaps in its library, renderer, CLI, or editor. Explore distinct art directions, including pixel art and reflective illustrated narration inspired by School of Life references. Build samples from reusable graph nodes and use selected visual references to guide and evaluate the results.

The work should answer two questions for each study. Can the current system create the intended look with its existing nodes? If not, what smallest reusable capability would make the result possible and improve other projects too?

## User workflow

1. Choose a visual idea, art direction, or reference image, clip, or effect. Record its source and the visible qualities to study, such as shape, density, motion, color, layering, and timing.
2. Search the node, element, and animation libraries. Check the capability guide and existing samples before creating new graph structures.
3. Create a project folder under `sample-project/` and build the composition in its `scene.graph.json` using the CLI and desktop editor. For image-led studies, create an original PNG with image generation, keep it in the sample's `assets/` folder, import it through `NODE-image-file`, then test how it can be transformed and animated in the graph.
4. Render a still or selected frames. Compare the result to the stated visual goal and adjust graph values and connections.
5. Record which existing capabilities were useful, which workarounds were needed, and which concrete system gap remains.
6. Keep a successful sample as a reusable reference. When a real gap is worth addressing, create a separate implementation task for the shared node, element, animation, renderer, CLI, or editor change.

## Data ownership and storage

| Data | Location and owner |
|---|---|
| Sample graph, local assets needed to reproduce it, and sample-specific notes | `sample-project/<sample-name>/` in this repository |
| Original image-generation output used by a sample | `sample-project/<sample-name>/assets/`, referenced from the graph with a project-relative path |
| Canonical reusable node, element, animation, validation, and renderer behavior | This repository's `library/` and shared runtime |
| Reference source, creator, URL, and study notes | The sample's `README.md` or `reference.md` |
| Production graph, footage, and deliverable renders | The owning video project, managed by VPS |
| Cross-sample capability findings | `docs/NODE_CAPABILITIES.md` when they describe actual supported behavior |

Use lowercase kebab-case sample folder names. Keep one editable graph as the sample's source of truth. A reference is a guide for analysis and recreation, not a project asset to redistribute. Only keep reference media in the repository when its source and usage rights allow it. Keep generated renders that are intentional comparison artifacts small and clearly named. Avoid committing transient frame sequences or caches.

## Reference-library use

- Review the locally available private visual reference library when choosing a target. Keep downloaded videos, source images, captures, contact sheets, and private analysis in that library.
- Study selected passages and record timecodes and observed visual traits before describing a reference or planning a recreation. The initial Romanticism overview was supplemented with two passage reviews for The Unsent Letter.
- Source rights for that study have not been checked. Use it for local analysis and create original visual assets. Do not copy its source media, captures, characters, or finished artwork into this public repository.
- For any reference-led sample that is shared publicly, include its public source and creator, distinguish observed details from recreation choices, and check rights for any included assets.

## Requirements

- Each study has a clear visual goal and a reproducible graph.
- The graph uses stable library IDs and the shared runtime. Scene-specific custom JavaScript or HTML is not required.
- A sample records its resolution, frame rate and duration when relevant, CLI or editor workflow, and how to render the result.
- Reference-led studies record the source and a short description of the traits being recreated. Keep the task focused on those traits instead of attempting pixel-perfect copying of an entire work.
- Separate observations about visual mismatch from the proposed cause. A sample should identify a node, property, connection, animation, renderer, or editor limitation when the evidence supports it.
- Promote reusable, tested combinations into elements or animations when they solve a broader job. Keep one-off composition choices in the sample graph.
- File a separate implementation task before expanding shared capabilities. Sample work may inform that task, but should not silently broaden the node roadmap.
- Update the capability guide only when a capability has been implemented and verified. Record open hypotheses and ideas in the sample notes or a proposed follow-up task.

## Suggested first studies

Choose a small set that explores different visual problems and art directions, rather than making several samples that only change a color or strength value.

1. **Pixel art.** Explore a compact palette, blocky silhouettes, deliberate pixel scale, and crisp edges. Identify which parts can be created procedurally and which are better represented by image assets.
2. **School of Life-inspired reflective illustration.** Select a short passage from the local reference study, record its timecodes, and describe the observed composition, illustration, typography, transitions, and pacing. Recreate a short original sequence from those traits.
3. **Generated PNG as an animated subject.** Create an original image with image generation, import it with `NODE-image-file`, and build a graph around it. The image node exposes only its file path. `NODE-transform` exposes numeric position, scale and angle. At the time of the first study, clips targeted grain properties and 3D rotation. See the [findings](#findings-and-priorities) for the subsequent 2D motion comparison.
4. **Snow or drifting particles.** Study sparse and dense flakes, depth, size variation, direction, and repeatable movement. This tests whether existing animation and particle capabilities are enough for a useful result.
5. **Film scratches and dust.** Study thin scratches, specks, flicker, and compositing over a solid or colored background. This tests masks, textures, blend modes, and animation.
6. **Reference recreation.** Select one still or short effect as a target and document its source and visual traits. Build the closest useful recreation from existing nodes, then describe any remaining gap precisely.

These are candidate studies, not requirements to implement specific nodes. Promote a node or animation proposal only after a graph demonstrates the need and the likely reusable behavior.

## Implementation phases

1. **Set up the study format.** Create a short sample note template covering goal, reference, current library review, graph design, render settings, result, observations, and proposed system changes.
2. **Review candidate references and styles.** Inspect the relevant local reference entries and gather passage-level evidence where needed. Keep source facts, interpretation, and original design choices separate.
3. **Explore existing capabilities.** Build initial samples with the current library. Reuse existing node instances and inspect their properties before proposing new node types. Include one image-generation PNG import study and check the current layer-animation limits.
4. **Compare and record.** Render repeatable frames and document what matches the visual goal, what does not, and what needs investigation. Keep reference information with its sample.
5. **Identify reusable improvements.** Group repeated needs across studies. Recommend a node or property only when it describes a coherent operation that can be implemented in the shared runtime and used in multiple graphs.
6. **Plan implementation separately.** Turn accepted improvements into focused task orders with schema, validation, renderer, CLI, GUI, documentation, and verification requirements as applicable.
7. **Maintain the sample set.** Keep sample instructions runnable and update documentation when library behavior changes. Treat samples as examples of the current system, not promises of complete Three.js or Fusion parity.

## Boundaries

- This task order covers visual experimentation, reference analysis, sample graphs, and capability findings.
- It does not authorize implementation of every node suggested by a sample. Shared feature work receives a separate task order and priority decision.
- Do not introduce custom scene scripts or per-sample rendering pipelines.
- Do not copy reference images or video into the repository without a suitable license or permission.
- Do not copy source media or private captures from the internal reference library into this public repository. Local review does not grant public redistribution rights.
- Use original image-generation outputs for image-led studies and record their source asset path. Do not describe an unverified animation control as supported.
- Do not move VPS-owned projects or duplicate library implementations into VPS.
- Keep general animation curves, complete Fusion parity, and unsupported Three.js APIs within the existing roadmap boundaries.

## Findings and priorities

The first round paired two original coastal scenes. [Last Light](../../sample-project/last-light/README.md) draws a lighthouse from 73 nodes. [The Unsent Letter](../../sample-project/unsent-letter/README.md) uses 11 nodes and combines the reference and PNG studies. Both played through in Tauri and rendered at 24 fps through the CLI. The [study template](../../sample-project/STUDY_TEMPLATE.md) covers future comparisons.

1. **2D motion implemented.** The [motion task](TASK-ORDER_2D_TRANSFORM_ANIMATION.md) tested `ANM-transform-2d` on copies. [The letter push](../../sample-project/unsent-letter/README.md#try-a-flat-push) enlarged the envelope while keeping the print full bleed. Bypassing the mesh removed perspective and lighting, along with the title reveal. [The cloud pan](../../sample-project/last-light/README.md#pan-the-cloud) moved both rectangles 24 px right. Black and wrapped edges matched at the end, but fractional motion added two colors at frame 2. Keep both original graphs for their distinct visual goals.
2. **Clip compatibility implemented.** The Library disables incompatible targets and lists the missing numeric controls. The CLI uses the same check. Select the letter's **crop** for 2D motion, **card** for 3D rotation or Last Light's **water** for grain flicker. The image itself only exposes `file`.
3. **Consider grid-aware movement.** Last Light relies on six specific displacement samples. A step size in pixels could keep offsets aligned when timing changes. Try a second sprite or water study before expanding the grain schema.

The first two studies required no new shared implementation. Keep the graphic choices in their graphs. Snow and film wear remain optional future studies. The original generated PNG and all rendered media stay local. The letter instructions include a tested fresh-checkout substitute using the first graph.

## Acceptance checks

- [x] A sample note template makes visual goal, reference source, reproduction steps, result, and observations easy to record.
- [x] At least two distinct visual studies are saved as project-owned graphs using existing library entries.
- [x] The sample set includes a pixel-art study and a School of Life-inspired reflective illustration study based on reviewed passages.
- [x] An original image-generation PNG is imported through `NODE-image-file`; the study records which layer transforms and animation controls work and any missing controls.
- [x] At least one study is guided by a cited visual reference and describes the traits being recreated.
- [x] The School of Life reference is analyzed at selected timecodes before its visual traits are documented, and no uncleared source media or captures are added to the public repository.
- [x] Each sample can be reopened in the desktop editor and rendered with the documented CLI command.
- [x] The sample notes separate confirmed limitations from ideas that still need testing.
- [x] Repeated needs are summarized into a prioritized list of proposed shared improvements, each linked to a study that demonstrates it.
- [x] Accepted feature proposals are tracked in separate implementation task orders before changes to the shared library or runtime begin.

## Related documents

- [Node capabilities](../NODE_CAPABILITIES.md)
- [Procedural node scope and property coverage](TASK-ORDER_PROCEDURAL_NODE_SCOPE_AND_PROPERTIES.md)
- [CLI and graph format](../../cli/README.md)
- [User Guide](../../USER_GUIDE.md)
- [Masked grain walkthrough](../../cli/README.md#grain-patches)
