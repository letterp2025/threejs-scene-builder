# Task Order — First-class composition nodes

| Task ID | Status | Last updated |
| --- | --- | --- |
| THREEJS-GUI-010 | Implemented, acceptance incomplete | 2026-12-23 |

## Objective

Make a composition a real node in the scene graph. Authors create it from the Library, define its frame size and local duration, open it to build an inner graph from ordinary library entries, and connect the composition node to the surrounding graph through visible ports.

An open composition shows its inner nodes and their connections, its named composition node, and the links that enter or leave the composition. A closed composition shows its named node with the same outside connections. Highlights remain teaching records and do not create compositions.

## Intended workflow

1. Search the Library for **Composition** and add the node to the scene.
2. Set the composition name, width, height, pixel aspect ratio, frame rate, and duration.
3. Open the node. Search the Library for nodes, elements, and animations, then add them to that composition's inner graph. Its animations use the composition's local clock.
4. Connect inner nodes through their normal typed ports. When an inner input needs a source from outside, expose that exact input on the composition node and connect an outside source to the new composition input.
5. Choose the inner layer that becomes the composition's published layer. Outside consumers connect to the composition node's layer output.
6. Close the composition to show one node in the outer graph. Reopen it to edit its contents.
7. Use regular node removal and composition ungrouping to keep authored inner nodes available.

## Canvas contract

```text
Open

  [inside node] ──> [inside node] ──> [Composition: Build card A] ──> [outer node]
       ▲                                      ▲
       └──────── composition input plug ──────┘

Closed

  [outside source] ──> [Composition: Build card A] ──> [outer node]
```

- The composition card is an actual graph node. It remains visible while the composition is open.
- The dashed boundary encloses the inner graph and its composition node.
- Outside links terminate at the composition node's exposed ports. In the open view, each input plug also identifies the exact inner destination it feeds.
- The inner final layer feeds the composition node. Its `layer` output is what outside nodes and the scene output use.
- Closing hides inner nodes and internal links. It keeps the composition node and all of its outside links.
- Selecting an inner node updates the Inspector with that real node. Selecting the composition node edits its name, input interface, and published layer.
- Highlight selection never changes composition membership or creates a composition.

## Data ownership and graph contract

The owning project's `scene.graph.json` remains the only editable scene source. The shared library owns the reusable `NODE-composition` definition. Project-specific composition contents, interface mappings, and instances stay in the project graph.

```json
{
  "nodes": [
    { "id": "buildCardA", "ref": "NODE-composition", "version": "1.0.0", "props": { "name": "Build card A" } },
    { "id": "letterA", "ref": "NODE-text", "version": "1.1.0", "props": {} },
    { "id": "cardA", "ref": "NODE-composite", "version": "1.1.0", "props": {} }
  ],
  "compositions": [
    {
      "id": "buildCardA",
      "members": ["letterA", "cardA"],
      "inputs": [{ "port": "backplate", "to": "cardA.background" }],
      "output": "cardA.layer",
      "settings": {
        "width": 1920,
        "height": 1080,
        "pixelAspectRatio": 1,
        "fps": 30,
        "frames": 120,
        "preserveResolutionWhenNested": true,
        "preserveFrameRateWhenNested": true
      }
    }
  ],
  "links": [
    { "from": "backplate.layer", "to": "buildCardA.backplate" },
    { "from": "buildCardA.layer", "to": "moveCard.source" }
  ]
}
```

- `id` identifies the `NODE-composition` node instance. Composition node IDs and composition metadata IDs are the same.
- `members` lists direct child instances. A nested composition node is a member of its parent. Descendant membership is derived through the nested composition.
- `inputs` publishes stable named typed ports. Each port maps to one exact member input endpoint. Root links connect outside sources to these ports.
- `output` identifies one layer endpoint inside the composition. The composition node publishes that layer through its own `layer` output.
- `settings` defines local width and height in pixels, pixel aspect ratio, frame rate, and frame count. Duration in seconds is `frames / fps`. Composition timeline clips use local frame indices.
- Nested rendering maps parent time to composition time in seconds. The preserve settings control whether the nested composition retains its own frame rate and resolution or conforms to its containing composition.
- Each composition retains a render operation. Its source is evaluated at the local frame size and time, then sampled by the parent.
- All node, animation, and data-link instance IDs remain flat and unique in the project graph. Composition membership defines the canvas scope and interface.
- Input aliases resolve to typed member ports. A single operation list carries the parent hierarchy and local settings for playback and export.
- Reading an older graph with grouping metadata creates composition node instances and rewrites crossing links into exposed ports without changing the rendered result.
- Missing `compositions` remains valid for legacy graphs. Empty or unfinished compositions are valid editor drafts until a layer output is chosen and required inputs are connected.

## Requirements

### Create and edit from the Library

- Add `NODE-composition` as a searchable, insertable library entry with a name and layer output.
- Adding a composition node creates an empty project composition with a stable ID. Do not create it from a highlight.
- Define local width, height, pixel aspect ratio, frame rate, and frame count in the composition settings. Expose the two nested preserve settings. The default composition duration and frame size come from the containing graph when the node is inserted.
- While a composition is open, adding a node, element, or animation from the Library adds it to that composition's membership. Library search and descriptions remain available.
- Preserve existing Library search, insertion, property defaults, asset prompts, and animation target behavior outside compositions.
- Add and remove inner entries through shared CLI and GUI graph operations. Do not require a modal member checklist.

### Connect composition ports

- Expose a typed composition input when an outside node is connected to an inner node input. Reuse an existing exposed port when it maps to that same destination. Remove unused exposed ports after disconnects or inner node removal.
- Outside connection pickers list the composition node and its `layer` output. Inside input pickers list compatible inner sources and the composition's exposed inputs.
- Validate input types, one-writer rules, output types, unknown ports, ownership, cycles, and nested input mappings before saving.
- Keep one published layer per composition for the first release. Show every external consumer of that output.
- Inner node IDs, values, animation targets, and internal links stay stable while opening, closing, editing, saving, and reopening.
- Ungrouping removes the composition node and interface mappings while retaining inner nodes and reconnecting valid links. Removing a composition with outside consumers requires a clear replacement or disconnect action.

### Preserve rendering and projects

- Resolve nested compositions, exposed inputs, elements, timeline clips, and the scene output into the current evaluator's flat typed operation plan.
- Render each composition at its own frame size and evaluate its timeline against its local duration and frame rate. Sample nested output into the parent at matching time in seconds, honoring the preserve settings.
- When a composition has no frame at the requested parent time, return a transparent layer. Match composition pixel aspect ratio when displaying or nesting its image.
- Composition opening and closing are editor state only and never dirty the project file.
- Migrate existing group-style compositions on read. Preserve highlights and do not use them as membership data.
- Validate legacy migration and composition changes through preview and export using the same project graph.
- Keep reusable node definitions in this repository and scene-specific composition contents and assets in their owning project.

## Boundaries

- One published layer per composition in this release.
- No reusable saved composition templates, separate child documents, multiple output layers, or 3D layer semantics.
- Pixel aspect ratio is stored and displayed for the composition. Non-square-pixel export formats and advanced color management are deferred.
- Painting and animation library expansion remain deferred.
- Composition membership and exposed interfaces are graph structure. Highlights remain independent teaching metadata.

## Implementation phases

| Phase | Deliverable | Difficulty out of 5 |
| --- | --- | --- |
| 1. Node and data contract | Add the Library composition node, local settings, dynamic typed interface ports, and legacy group migration. | 4 |
| 2. Nested evaluation and rendering | Build composition-local timelines and dimensions, map parent time, honor nested preserve settings, and keep preview, playback, and export aligned. | 5 |
| 3. Library workflow | Scope Library additions to the open composition and route typed connections through exposed inputs and outputs. | 4 |
| 4. Canvas and Inspector | Keep the composition node visible when open, render inner nodes and boundary plugs, collapse to one card, and edit composition settings and interface. | 5 |
| 5. Compatibility and guidance | Update CLI, user guide, graph examples, migration notes, and acceptance coverage. | 3 |

## Implementation notes

Each card has an Expand or Collapse control. The editor keeps one branch open at a time, including ancestors. Opening a different branch moves Library insertion to that composition. The scene transport remains global while the clip lanes use the open composition's frame range. Existing projects load collapsed. Connecting a source to a member input creates the exposed port automatically.

## Acceptance checks

- [ ] Search the Library for Composition, add an empty composition node, and edit its name.
- [ ] Edit width, height, pixel aspect ratio, frame rate, duration, and both nested preserve settings. Confirm the local timeline reflects the new frame count.
- [ ] Open the composition and add inner NODE, ELM, and ANM entries from the Library. They belong to the open composition.
- [ ] Connect internal nodes and expose a compatible outside source to an exact inner input. Show the crossing port and mapping in the open view.
- [ ] Choose an internal layer as the composition output and connect the composition node to multiple outside consumers and the scene output.
- [x] Close the composition and verify only its named node appears with all outside wires attached to its ports.
- [ ] Reopen, inspect and edit an inner node, disconnect and reconnect an exposed input, save, reload, and confirm the interface persists.
- [ ] Nest compositions with different dimensions, pixel aspect ratios, frame rates, and durations. Compare the nested layer at matching parent times and beyond the child duration.
- [ ] Exercise nested compositions, animations targeting inner nodes, elements, shared external sources, output changes, ungrouping, and removal.
- [x] Migrate an existing group-style composition and compare its output to the original at representative frames.
- [ ] Confirm highlight selection, creation, and edits do not create or change composition nodes.
- [ ] Reject incompatible ports, duplicate writers, missing output, cycles, invalid ownership, and broken migration without partial writes.
- [ ] Add composition-specific automated regression coverage for Library insertion, collapse and reopen, exposed inputs, nested evaluation, migration, and invalid graph operations.

### Checks completed

- In the assembled editor with read-only CLI data, expanded an existing two-member composition, selected an inner node and collapsed it. Both outside connections stayed attached. Library search returned Composition.
- Compared the original flat graph and migrated graph in the same WebGL context at frames 0, 44, 84 and 119. The decoded pixels matched.
- Exercised nested CLI insertion, duration and frame size, animation, shared input routing, disconnect, reconnect and ungrouping in a temporary graph.
- The repository test suite passed 43 tests during review, but it contains no composition-specific automated tests. Composition acceptance coverage remains incomplete.

## Related documents

- [Previous collapsible composition implementation](TASK-ORDER_NESTED_GRAPH_COMPOSITIONS.md)
- [CLI and graph format](../../cli/README.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
- [Named graph highlights and pattern guidance](TASK-ORDER_HIGHLIGHT.md)
- [Graph canvas panning and highlight focus](TASK-ORDER_GRAPH_CANVAS_PANNING_AND_HIGHLIGHT_FOCUS.md)
