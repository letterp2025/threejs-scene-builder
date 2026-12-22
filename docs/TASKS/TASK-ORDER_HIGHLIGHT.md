# Task Order: Named Graph Highlights and Pattern Guidance

- **Task ID:** THREEJS-GUI-006
- **Status:** Proposed; planning only
- **Last updated:** 2026-12-22

## Objective

Let a scene author name meaningful parts of a graph and bring each part into focus with one click. A highlight explains how a few nodes or clips work together, so a graph is easier to read than a canvas of equally prominent cards and links.

Use those named graph patterns as explicit examples for local, explainable recommendations while a user builds a scene. The editor should be able to recognize a known construction or a partial match and suggest a useful element, node, or connection. A recommendation must explain what it matched and wait for the user's action before changing the graph.

The graph JSON remains the source of truth for a scene's highlight groups. This is graph annotation and editor guidance; it does not change rendered pixels or scene evaluation.

## Current behavior

- The graph JSON stores `nodes`, `links`, `timeline`, and `output`. It has no named groups or annotations.
- The CLI's graph validation accepts only fields returned by `create()`. Adding an unknown top-level field currently makes a graph invalid.
- The Scene graph panel displays node and animation cards, data links, animation-target links, and the output. It supports selecting a card or connection, but it has no named group picker.
- `ELM` entries already package reusable node arrangements. The repository's sample graphs show larger hand-built constructions.

## Proposed graph data

Add an optional top-level `highlights` array. Each record names a set of graph entry IDs:

```json
"highlights": [
  {
    "id": "grain-overlay",
    "name": "Grain overlay",
    "description": "Blend a grain layer over the base image.",
    "members": ["grain", "base", "merge"]
  }
]
```

- `id` is a unique, stable identifier within the graph.
- `name` is the short label shown in the editor.
- `description` is optional explanatory text.
- `members` is a nonempty list of IDs from `nodes` or `timeline`. It may include atomic nodes, elements, and animation clips.
- Internal data links and animation-target links are derived from existing graph fields. Do not duplicate connections in a highlight record.

The exact serialized field shape is to be confirmed in phase 1. Keep membership based on graph instance IDs so it survives changes in canvas layout. If a member is deleted, remove it from the group; remove a group if it has no members left. Renaming an instance must update its highlight memberships.

Older graphs without `highlights` must continue to open as graphs with no highlights. Define an explicit compatibility normalization in the graph loader and CLI. New graphs should serialize `"highlights": []`. Keep the graph schema version policy deliberate and document it; do not make existing graphs fail just because they predate this optional annotation.

## User workflow

1. Create a named highlight from a chosen set of graph entries, provide a readable name, and optionally add a short explanation. Authors can manage groups in the editor or through CLI commands.
2. The Scene graph panel shows a persistent yellow line or marker on the **Show highlights** control when the graph has one or more saved highlight records. This indicates that the project's `highlights` array is populated, even when no group is active or the visual overlay is hidden.
3. Open the **Highlights** control in the Scene graph panel and click a name to select the active group. Its visual emphasis is shown by default.
4. Use **Show highlights** to toggle the active group's visual emphasis on or off. When off, the group remains selected and available; the graph returns to its ordinary card and link appearance. Toggling it on restores the emphasis.
5. Click the active name again or choose **Clear highlight** to clear the active group. The yellow availability marker remains while the graph still has saved highlight records. Selecting a card still selects it for the existing Inspector workflow.
6. While constructing a graph, review a local recommendation when its structure matches a known pattern or the beginning of one. The suggestion identifies the pattern, the matched entries, and a possible next step. The author chooses whether to apply it.

## Data ownership

| Data | Owner and location |
|---|---|
| Highlight memberships and labels for a particular scene | The owning project's `scene.graph.json` |
| Node, element, and animation definitions and implementations | This repository's canonical `library/` and shared runtime |
| Editor's active highlight and temporary focus state | GUI session state; do not save it to the graph |
| Curated examples used to seed reusable pattern recommendations | Repository-owned library entries and approved `sample-project/` graphs |
| Production project structure, assets, footage, and renders | VPS and the owning video project |

Do not move project graphs or assets into this repository. Do not duplicate library implementations in VPS. A project's highlight records annotate its graph; they do not copy or override node definitions.

## Requirements

- Add `highlights` to the graph creation and compatibility path. The CLI, GUI, and validator must read and write the same contract.
- Validate unique highlight IDs, nonblank names, nonempty member lists, unique member IDs, and that every member refers to an existing graph node or timeline clip.
- CLI authoring must support creating, editing, listing, and removing highlights and their members. Invalid edits must fail before replacing the graph file.
- The editor must provide a discoverable Highlights control in or beside the Scene graph toolbar and a clear way to author and manage the records.
- Provide a **Show highlights** button in the Scene graph panel. It toggles the active group's visual emphasis without deleting or deselecting the saved group. Selecting a group turns the emphasis on; turning it off preserves the active group so it can be restored.
- Show a persistent yellow line or marker on the **Show highlights** control whenever `highlights.length > 0`. It indicates saved highlight data exists, independently of the toggle state or active group. Hide it when the array is empty.
- When shown, a group emphasizes all member cards and the relevant internal data and animation links. Keep nonmembers visible at reduced emphasis so the surrounding graph remains understandable.
- Highlighting is a view action. It must not change selection, connections, node values, animation timing, output, or rendered pixels. Normal selection and Inspector editing continue to work.
- Support overlapping highlights. Only one group is active at a time; activating another replaces the current highlight, and a clear action restores the ordinary graph view.
- Highlight controls and cards remain keyboard accessible, with visible focus and accessible names. Do not communicate membership through color alone.
- Pattern recommendations use a local, inspectable source of known patterns. Match by stable library refs and typed link/target structure, not project-specific instance names or canvas positions. Ignore property differences unless a pattern explicitly documents them.
- A recommendation states what matched and what it proposes. It never adds, removes, or reconnects entries without an explicit user action.
- Keep pattern recognition deterministic and local. No network calls, remote learning, or automatic scanning of arbitrary project folders.

## Boundaries

- Do not change the renderer, scene output, pixel behavior, animation evaluation, or media export for highlighting.
- Do not turn highlights into graph containers, collapsible groups, new node kinds, or saved canvas layouts.
- Do not infer that adjacent nodes are a reusable pattern without an explicit known example or library definition.
- Do not introduce a fourth library entry kind solely to hold pattern matches. Start from existing `ELM` definitions and explicitly curated graph examples; separate a new catalog design if evidence shows that is insufficient.
- Do not automatically rewrite a graph after a recommendation, and do not add AI or network dependencies.
- Do not make a project graph depend on a pattern catalog to render or validate.

## Implementation phases

1. **Data contract and compatibility.** Confirm the `highlights` record shape, member-ID rules, graph schema-version treatment, load normalization, and deletion/rename behavior. Verify older graphs remain readable and new graphs receive an empty collection.
2. **CLI and validation.** Add commands for authoring and inspecting highlights. Validate names and membership against node and timeline IDs, preserve atomic writes, and document examples in the CLI guide.
3. **Editor authoring and focus.** Add a Highlights picker and group editor. Support creating a group from chosen graph entries, editing its label or description, and removing it. Clicking a name highlights its members and their relationships without taking over ordinary card selection.
4. **Pattern recognition and recommendations.** Define a normalized pattern representation from curated highlights and existing `ELM` definitions. Add local matching for complete and partial graph structures. Present the matched pattern, evidence, and a useful next action in Library or another clearly discoverable editor surface. Keep all graph changes behind an explicit user action.
5. **Review and documentation.** Exercise old and new graphs, overlapping groups, deleted members, animation membership, keyboard navigation, and recommendations. Update the CLI and desktop guides and document where curated recommendation examples live.

## Acceptance checks

- A graph created by the CLI contains an empty `highlights` array. Existing graphs without that field open and validate as having no highlights.
- The CLI can create, inspect, revise, and remove a named highlight. Validation rejects duplicate IDs or members, blank names, empty member lists, and missing graph-entry references without damaging the file.
- Removing or renaming a node or timeline entry leaves highlight membership valid according to the documented cleanup rule.
- The editor can create and manage highlights over nodes, elements, and animation clips.
- A persistent yellow line or marker on **Show highlights** is visible when the graph has one or more saved highlight records, including when none is active or emphasis is toggled off, and absent when the array is empty.
- Clicking a highlight name activates that group and shows its emphasis. Unrelated graph entries recede while remaining visible.
- Toggling **Show highlights** off restores the ordinary graph appearance but preserves the active group; toggling it back on restores the same emphasis. Clearing the group clears its selection without deleting saved records.
- Activating a highlight does not alter graph selection, Inspector values, graph data, preview pixels, or output. Selecting an entry after activating a highlight continues to work normally.
- Keyboard users can reach, activate, and clear highlights and can identify highlighted membership without relying on color alone.
- A curated complete pattern and partial pattern produce a local recommendation that names the evidence and proposed next step. Dismissing or ignoring it leaves the graph unchanged; accepting an action performs only the stated edit.
- Recommendation matching does not depend on node instance IDs, display names, or editor layout and makes no network requests.
- Documentation explains the JSON shape, CLI authoring, editor interaction, legacy graph behavior, recommendation source, and limits.

## Open decisions

- Should the group record use `members` as proposed, or separate `nodeIds` and `animationIds`? `members` keeps one ordered list but accepts either graph-entry kind.
- Should highlights be ordered by authored order, alphabetically, or allow user reordering? Preserve authored order for the first version unless the UI demonstrates a need for ordering controls.
- Which curated sources seed recommendations: `ELM` definitions, highlighted patterns in repository samples, or both? Production project highlights must not become shared recommendation data unless the author explicitly promotes them.
- Should a match recommend an existing `ELM`, a missing node/connection, or both? Keep the suggestion specific to the evidence and avoid a generic score with no actionable explanation.
- Should the authoring UI use a searchable checklist or a selection workflow on the canvas? Choose the smallest accessible workflow that supports graphs with many entries.

## Related documents

- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Procedural node scope and properties](TASK-ORDER_PROCEDURAL_NODE_SCOPE_AND_PROPERTIES.md)
- [CLI and graph format](../../cli/README.md)
- [Desktop editor guide](../../gui/README.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
