# Task Order: Editable Nested Graph Compositions

- **Task ID:** THREEJS-GUI-009
- **Status:** Planned
- **Last updated:** 2026-12-23

## Objective

Let authors group a connected part of a scene graph into a named, editable composition. Show that composition as one card in its parent graph, with a clear way to enter and edit its internal graph. Its exposed output can connect to nodes outside the boundary, so an outer transform can affect the finished composition while an inner transform affects only its own child layer.

Use **Composition** as the user-facing name. A composition is a graph container, not a new atomic rendering operation. Keep atomic operations as `NODE` entries and retain `ELM` for reusable library elements.

## Current behavior and motivation

- The Scene graph shows all graph nodes on one canvas. Named highlights explain selected entries and dim unrelated entries, but do not change graph structure.
- The **Build card A** highlight in the current example covers `backplate`, `letterA`, and `cardA`. A composition would contain those entries and appear as one parent-graph card.
- `ELM` definitions already bundle pinned child nodes and links, expose selected child properties, and publish one layer output. They are repository-owned reusable entries, support one level of composition, and can be unpacked into project nodes. The editor does not currently group selected project nodes into an editable container or let the author enter one.
- Existing graph links are typed. An outer `NODE-transform` can already consume a layer output from an element. The required model should carry this same behavior across user-authored compositions.

## User workflow

1. Select connected graph entries, or choose **Create composition from highlight** for a useful existing selection such as **Build card A**.
2. Give the new composition a name. The editor replaces its members with one composition card in the parent graph while retaining their internal connections.
3. Incoming and outgoing links that cross the new boundary appear as typed composition ports. Existing external links are rewired through those ports.
4. Open the composition to see its child graph, edit child properties, and add or connect internal nodes using the existing graph workflow. A breadcrumb or equivalent control returns to the parent graph.
5. Use the composition output in the parent graph. For example, connect it to `NODE-transform` to move the finished card, then connect that result to a transition.
6. Ungroup the composition when the author wants its nodes back in the parent graph.

## Data ownership

| Data or behavior | Owner and location |
|---|---|
| Project-authored composition membership, internal graph, ports, and stable child IDs | The owning project's `scene.graph.json` |
| Reusable `NODE`, `ELM`, and `ANM` definitions and implementations | This repository's canonical `library/` and shared runtime |
| Composition navigation, active parent path, and temporary view state | GUI session state |
| Media, artwork, and other project assets | The owning video project, referenced by paths in its graph |

Keep `scene.graph.json` as the editable scene source. Do not create a scene-specific JavaScript, HTML, or library file to hold a project-authored composition. A tested composition can be promoted separately to a canonical `ELM` when it is broadly reusable.

## Requirements

- Store project-authored compositions as nested graph data in the owning scene graph. Define stable instance IDs and reference paths for entries at every composition depth.
- Provide explicit graph operations to group and ungroup entries. Grouping must preserve child definitions, properties, links, output selection, compatible animation targets, and current rendered behavior.
- Allow grouping from a manual selection and from the active highlight's members. Using a highlight as the selection source must preserve or deliberately remap its lesson record and member references.
- Represent every connection crossing a composition boundary with a typed input or output port. Preserve port types and connection direction. Support the layer output needed for image compositions and define how additional or multiple boundary outputs work.
- Render the composition as one card in its parent graph. Provide a discoverable action to enter it and show its internal nodes and links. Child selection must continue to update the Inspector.
- Preserve the distinction between transforms inside and outside a composition. An internal transform affects its child before the composition output; an external transform affects the completed output layer.
- Allow a composition output to connect to current downstream nodes, including `NODE-transform`, `NODE-composite`, and `NODE-transition`.
- Preserve existing graph validation and report missing ports, invalid nested references, unsupported connections, and composition cycles with the relevant composition and child IDs.
- Keep all compositions on the project's existing frame clock in this task. Decide where animation clips targeting nested children are serialized and how targets are scoped, then preserve their existing evaluation and timing. Do not introduce a separate composition frame rate or local time editor here.
- Keep node cards, internal properties, and graph connections editable after save and reopen. Preserve legacy graphs that contain no compositions.
- Keep composition structure, validation, CLI behavior, and GUI editing aligned. Document the graph JSON contract and command support if grouping is exposed through the CLI.

## Boundaries

- Do not implement this as a new atomic `NODE` with a renderer-only shortcut.
- Keep named highlights as teaching and focus metadata. They can provide a selection when creating a composition, but activating a highlight alone does not create or collapse a container.
- Do not move project-authored compositions into the repository's shared `library/elements/` folder. Promote reusable designs to canonical `ELM` entries only through a separate explicit curation step.
- Do not add independent nested timelines, local frame rates, or a general keyframe editor.
- Do not add painting tools, editable Krita documents, frame-by-frame animation, audio, video track editing, or media import changes.
- Do not add saved canvas coordinates or require manual node positioning. Keep graph layout derived from nested structure.
- Do not change output pixels for existing graphs or require scene-specific source code.

## Implementation phases

1. **Composition contract.** Define the nested `scene.graph.json` shape, stable scoped IDs, typed boundary ports, output selection, and compatibility behavior. Settle how grouping and ungrouping update highlights and how animation clips target nested children. Confirm how the project-local container relates to shared `ELM` definitions.
2. **Graph operations and evaluation.** Add group, ungroup, nested validation, and recursive evaluation. Preserve external links and output references when a selection becomes one composition. Reject invalid boundaries and cycles before writing the graph.
3. **Nested editor navigation.** Show composition cards in the parent graph, support entering and returning from a composition, and keep selection, Inspector editing, graph focus, and editor state coherent at each depth.
4. **Composition boundary behavior.** Verify inner transforms and properties affect child content before the output is formed. Verify outer nodes and animations can operate on the exposed composition result without changing the child graph.
5. **Regression and documentation.** Exercise group and ungroup round trips, nested compositions, transition sequences, existing elements, animation targets, saved highlights, old graphs, CLI and GUI editing, and output parity. Document the supported nesting and port rules.

## Acceptance checks

- Grouping the `backplate`, `letterA`, and `cardA` entries from **Build card A** produces one composition card in the parent graph and preserves the composed image.
- Entering that composition shows its editable internal graph. The author can inspect and change its child nodes, then return to the parent graph.
- An internal transform changes its child before composition. A `NODE-transform` connected outside changes the complete composition output.
- Composition outputs can connect to the existing transition chain, allowing composed cards to serve as the A, B, or C visual states.
- Every connection crossing the composition boundary is represented by a valid typed port. Grouping and ungrouping preserve links, output, properties, and compatible animation behavior.
- Creating a composition from an active highlight follows the documented membership update rule and leaves other highlights valid.
- Nested compositions validate and render deterministically. Invalid child references and cycles fail with actionable context.
- Existing `ELM` entries remain reusable library definitions and retain their add, inspect, and unpack behavior.
- Saving and reopening preserves composition contents, navigation targets, and graph evaluation. Existing graphs without compositions still load and render with matching output.
- Project compositions remain in `scene.graph.json`, and assets remain with their owning project.

## Related documents

- [Named graph highlights and pattern guidance](TASK-ORDER_HIGHLIGHT.md)
- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Graph canvas unbounded panning](TASK-ORDER_GRAPH_CANVAS_UNBOUNDED_PANNING.md)
- [Reusable elements](../../library/elements/README.md)
- [Reusable animations](../../library/animations/README.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
- [CLI and graph format](../../cli/README.md)
