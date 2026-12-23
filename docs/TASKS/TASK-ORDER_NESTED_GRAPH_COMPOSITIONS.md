# Task Order – Collapsible compositions on a flat scene graph

| Task ID | Status | Last updated |
| --- | --- | --- |
| THREEJS-GUI-009 | Superseded | 2026-12-23 |

> This first pass groups existing flat nodes around a chosen member output. The current product contract makes composition a first-class canvas node with a Library workflow, exposed ports, and editable inner contents. See [THREEJS-GUI-010](TASK-ORDER_FIRST_CLASS_COMPOSITION_NODES.md).

## Objective

Give authors a precomposition workflow on one canvas. Build a visual from ordinary editable nodes, choose the layer that finishes it, then treat that result as one layer anywhere downstream. **Composition** is the editor name for this group. Its final node stays visible as the handle for opening and closing it.

Keep one flat processing graph. A top-level `compositions` array records membership, hierarchy and the chosen output. The wiring determines what renders. Folding changes only what the editor shows.

## What the author sees

In **Build card A**, the letter can move across the backplate while the whole card independently scales or turns on its way into the transition.

```text
Open on the scene canvas

  backplate (also feeds B and C) ───────────┐
                                           ▼
  letterA ──► moveLetter ───────────► [− Build card A · cardA] ──► moveCard ──► changeToB.from

Collapsed on the same canvas

  backplate (also feeds B and C) ───► [+ Build card A · cardA] ──► moveCard ──► changeToB.from
```

Here `cardA` is the existing `NODE-composite`. It combines the background and foreground. Its `cardA.layer` output is the finished picture. The composition name and toggle sit on that final card in both views. There is no extra rendering step or duplicate output card.

| Edit | Visible effect |
| --- | --- |
| Animate `moveLetter` before `cardA.foreground` | Only the letter moves relative to the background. |
| Animate `moveCard` after `cardA.layer` | The letter and background move together, including the letter's own motion. B and C keep their positions. |
| Change the shared `backplate` itself | A, B and C all receive the edited source. |
| Place the finished card over another image using an outer `NODE-composite` | Its foreground opacity controls the contribution of the entire card. |

## User workflow

1. Select connected entries or choose **Create composition from highlight**. Review the proposed members, shared inputs and final layer. Suggest the unique final layer when possible. Let the author choose when ambiguous.
2. Name the composition and confirm. Keep the final card in view. Show its name, output node ID, member count and an accessible **Expand** or **Collapse** control.
3. Expand inline. Show the ordinary editable cards and links with a visible group boundary. Select any member to inspect it. Add, remove, connect or animate members, including existing elements and smaller compositions. Keep the surrounding scene visible.
4. Collapse. Hide internal cards and wires, retain incoming connections and the final output, and allow the author to connect that output just like any layer. Keep the same editing and rendering behavior in either view.
5. Connect a transform, effect, composite or transition downstream. Reopen and edit the contents at any time. The downstream treatment continues to apply to the updated result.
6. **Ungroup** removes the grouping and reveals the members with all authored edits intact. **Expand** simply opens the group for editing.

## Data ownership and graph contract

The owning project's `scene.graph.json` is the only editable scene source. This fragment shows the added key after inserting the inner transform in the example above.

```json
{
  "compositions": [
    {
      "id": "build-card-a",
      "name": "Build card A",
      "members": ["letterA", "moveLetter", "cardA"],
      "output": "cardA.layer"
    }
  ]
}
```

- **Project graph.** Keep instances in `nodes`, connections in `links`, clips and targets in `timeline`, lessons in `highlights` and the scene result in the root `output`. Accept an absent `compositions` as an empty list. Existing scenes need no migration.
- **Composition.** Use a stable unique ID, a nonblank name, distinct direct member IDs and one real layer endpoint. For example, the outer link is still `{"from":"cardA.layer","to":"moveCard.source"}`. Creating a composition preserves the current scene output. **Use as output** explicitly sets the scene output to the real endpoint.
- **Hierarchy.** An optional `parentId` on a composition names its enclosing composition. Omission means top level. Each node or element belongs directly to at most one group. Include descendants when determining the enclosing group's contents. A parent can use a child's published layer as its own output. Keep all IDs stable and all processing links flat.
- **Animations.** Display clips with their targets. Derive their group from the target so a clip stays attached when membership changes. Keep the existing project frame clock and target IDs. An outer animation targets a compatible downstream node such as `moveCard`.
- **Editor session.** Keep expansion, temporary highlight reveals, selection, pan and zoom per scene in memory. Open saved groups collapsed on a fresh load. Toggling a group must never dirty the file.
- **Library and media.** This repository owns canonical `NODE`, `ELM` and `ANM` entries. Project compositions stay local. Assets stay with the video project. Reusable library elements retain their current expansion and unpack behavior.

## Requirements

### Preserve the finished layer

- Allow any supported combination of nodes, elements, typed links and compatible animation inside the group. Choose a layer produced by a member as the final output. Allow unfinished branches while editing under the existing draft rules. Use explicit compositing nodes to combine branches. Preserve the output's existing alpha, dimensions, edge behavior and timing.
- Evaluate the flat graph once through the existing pipeline. For each frame, upstream work produces the chosen layer and downstream operations consume it. Outer settings affect that result without rewriting inner properties or animation values. Two branches can consume the same result and apply independent effects.
- When changing the final node, show which external consumers will follow it. On confirmation, update the group endpoint, affected enclosing outputs, outgoing links and any scene output using the replaced result together. Keep internal connections intact. Reject an invalid edit before writing.

### Handle shared sources and connections

- Derive inputs from links entering the group. Each displayed port maps to the exact typed destination inside, including the destination instance and port when names repeat. Offer compatible free member inputs when connecting to a collapsed card, including after a disconnect. Keep one writer per input. Show every consumer of the published layer.
- For the first release, allow one published layer with any number of consumers. Keep a source used outside the selection upstream as a shared input when its output differs from the finished layer. Preview this adjustment before creation. If other internal results must also leave the group, identify the conflicting links and let the author revise the selection. Never silently drop, copy or reroute a shared source.
- In the A/B/C scene, the original highlight includes `backplate`, `letterA` and `cardA`. Propose `letterA` and `cardA` as members and retain `backplate.layer → cardA.background` as an incoming link. B and C keep both of their original background connections. A private backplate can be included when it only feeds A.
- Grouping, folding and ungrouping preserve all real links, IDs, properties, timeline targets, highlights and the selected scene output. Ungrouping a parent promotes its direct members and child groups one level. Validate membership edits, removal and element unpacking through the same rules. If removing the final node would break the group, offer output replacement or ungrouping first.
- Reject unknown or duplicate members, conflicting ownership, missing parents, hierarchy cycles, invalid outputs, incompatible connections and processing cycles. Report the affected composition and instance IDs with the offending endpoint where relevant. Leave the last valid graph intact on failure.

### Keep editing predictable

- Draw cards, port markers, wires and hit targets from the same visible graph. When groups share a final card, show a separate named toggle for each visible level. Collapsing a parent preserves its children's expansion choices. Anchor the view on the final card during a toggle and retain pan, zoom and Fit.
- Selecting the final card inspects its real node. Keep group actions distinct from node selection. If folding hides the selection, move selection and Inspector to the visible final card.
- Highlights remain independent teaching records and may overlap. Creating a group from one leaves the lesson intact. Focusing a lesson temporarily reveals hidden members and their relevant connections. Restore the previous fold state when focus ends. **Show full graph** keeps the lesson visible in context.
- Use shared validation and edit operations for CLI and GUI. Support listing, creating, renaming, updating membership or output, and ungrouping compositions. Register GUI commands in the desktop bridge. Preserve metadata across existing read, edit, save, validate, preview and export paths.

## Boundaries

Keep this release on one canvas and one scene clock. Defer separate child documents, local timelines, independent frame rates, multiple published outputs, reusable composition instances, exposed child property overrides and new rendering or alpha semantics. Painting, media import changes, manual node positioning and library promotion are separate work.

## Implementation phases

| Phase | Deliverable | Difficulty out of 5 |
| --- | --- | --- |
| 1. Graph format | Accept optional metadata, validate membership, hierarchy, outputs and crossing links, and preserve old scenes. | 3 |
| 2. Editing operations | Implement shared selection analysis, group edits, safe output replacement, ungrouping, CLI commands and desktop bridge support. | 4 |
| 3. Canvas | Fold and expand inline, map visible ports to real endpoints and keep nested layout, selection, Inspector and highlights consistent. | 4 |
| 4. Whole-layer behavior | Verify inner and outer animation, shared inputs, multiple consumers and transitions through the existing evaluator. | 3 |
| 5. Compatibility and guidance | Check round trips, old scenes and preview/export parity. Document the JSON, CLI and editor workflow with the A/B/C example. | 3 |

## Acceptance checks

- [x] Create A, B and C from their lessons. All three can collapse independently around one shared backplate. A group with entirely private inputs collapses to its final card alone.
- [x] Compare frames before grouping, open, collapsed, after reopening and after ungrouping, including frames during both transitions. With identical processing links and values, preview and export match the original at each frame.
- [x] Use a visibly patterned background. Animate the letter independently, then scale or rotate the whole card. Verify both motions together, the other two cards and a second consumer of the original result. Disable the outer treatment by reconnecting the original layer and confirm the inner motion remains.
- [x] Add an effect inside an open group and make it the final output. Existing external consumers follow it. After save and reopen, the effect, connections and animations remain editable.
- [x] Connect and disconnect a collapsed input. Expand and verify the exact real port and wire. Exercise nested groups, shared final cards, Inspector selection, highlight stepping, Fit, pan and zoom.
- [x] Reject invalid membership, cycles, extra exits and missing ports with actionable errors and no partial writes. Check removal, element unpacking and ungrouping inside a parent.
- [x] Load a legacy graph, edit through both CLI and desktop, and reopen. Verify existing elements, highlights, target IDs, output selection and rendering. Confirm that toggling alone leaves the project file untouched.

## Verification record

- Built the desktop application with Cargo. Exercised the editor in Chromium using the project CLI in place of the native window bridge. The checks used temporary scene copies.
- Compared PNGs from the playback and render plans at frames 0, 43, 83 and 119 of the A/B/C sequence. Grouping preserved the images. Repeated the comparison on a gradient background with inner translation and outer rotation at frames 0, 24, 45 and 83.
- Checked manual selection, grouping from lessons, folding, Inspector selection, real input reconnection, output replacement, reopening and camera anchoring. Verified that folding left the file unchanged.
- Checked three levels of nesting, shared final cards, two downstream consumers, element unpacking, removal and child promotion. Rejected invalid edits left the saved graph intact.
- See [Build and fold a composition](../../USER_GUIDE.md#build-and-fold-a-composition) for the editor workflow and [CLI compositions](../../cli/README.md#compositions) for commands.

## Related documents

- [CLI and graph format](../../cli/README.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
- [Reusable elements](../../library/elements/README.md)
- [Reusable animations](../../library/animations/README.md)
- [Named graph highlights and pattern guidance](TASK-ORDER_HIGHLIGHT.md)
- [Graph canvas panning and highlight focus](TASK-ORDER_GRAPH_CANVAS_PANNING_AND_HIGHLIGHT_FOCUS.md)
- [Graph canvas unbounded panning](TASK-ORDER_GRAPH_CANVAS_UNBOUNDED_PANNING.md)
- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
