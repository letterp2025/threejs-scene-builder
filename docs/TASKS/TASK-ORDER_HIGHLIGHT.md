# Task Order: Named Graph Highlights and Pattern Guidance

- **Task ID:** THREEJS-GUI-006
- **Status:** Implemented with ordered graph dissection
- **Last updated:** 2026-12-22

## Objective

Let a scene author name meaningful parts of a graph and bring each part into focus with one click. A highlight explains how a few nodes or clips work together, so a graph is easier to read than a canvas of equally prominent cards and links.

Use a separate, repository-owned pattern catalog as explicit examples for local, explainable recommendations while a user builds a scene. The editor should recognize complete constructions and partial matches, then suggest a useful element, node, animation, or connection. A recommendation must explain what it matched and wait for the user's action before changing the graph.

These are related but separate data:

- A **project highlight** names graph entries in one project's `scene.graph.json`. It is for explaining and focusing that graph in the editor.
- A **shared pattern** is a curated structural example in a repository-owned JSON catalog. It is for recognizing graph constructions and making recommendations across projects.

A project highlight is not automatically added to the shared catalog. The catalog stores reusable structure, not a copy of a production project. Neither feature changes rendered pixels or scene evaluation.

## Starting behavior

- The graph JSON stores `nodes`, `links`, `timeline`, and `output`. It has no named groups or annotations.
- The CLI's graph validation accepts only fields returned by `create()`. Adding an unknown top-level field currently makes a graph invalid.
- The Scene graph panel displays node and animation cards, data links, animation-target links, and the output. It supports selecting a card or connection, but it has no named group picker.
- `ELM` entries already package reusable node arrangements with their internal links. `ANM` entries describe animation tracks; graph instances attach them to target entries. The repository's sample graphs contain larger constructions, but they are not tagged as patterns.
- There is no shared pattern catalog or project `highlights` data in the current code. `ELM` and `ANM` definitions and sample graphs exist, but they do not yet provide an indexed source for complete or partial pattern recommendations.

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
2. The Scene graph panel shows a persistent yellow line on the **Highlights** picker when the graph has one or more saved highlight records. This indicates that the project's `highlights` array is populated even when no group is selected.
3. Select a highlight name to emphasize its cards and internal links. The selected group's explanation appears beside the graph as a teaching step, with its focused entry IDs listed for reference.
4. Use **Previous** and **Next** to move through the highlights in their saved array order. The picker can jump directly to any step; choosing **None** clears the active step and restores the ordinary graph view.
5. Selecting a card still selects it for the existing Inspector workflow. Highlight steps only affect the graph's visual emphasis and explanation.
6. While constructing a graph, review a local recommendation when its structure matches a known pattern or the beginning of one. The suggestion identifies the pattern, the matched entries, and a possible next step. The author chooses whether to apply it.

## Data ownership

| Data | Owner and location |
|---|---|
| Highlight memberships and labels for a particular scene | The owning project's `scene.graph.json` |
| Node, element, and animation definitions and implementations | This repository's canonical `library/` and shared runtime |
| Editor's active highlight and temporary focus state | GUI session state; do not save it to the graph |
| Shared patterns used to recognize constructions and seed recommendations | Repository-owned JSON pattern catalog, derived from library definitions and explicitly curated examples |
| Production project structure, assets, footage, and renders | VPS and the owning video project |

Keep the shared pattern catalog as structural metadata, separate from executable NODE, ELM, and ANM definitions. A pattern can refer to those definitions and describe instance aliases, typed links, and animation-to-target relationships. Do not move project graphs or assets into this repository. A production highlight can inform a shared pattern only through explicit curation that removes project-specific data.

## Requirements

- Add `highlights` to the graph creation and compatibility path. The CLI, GUI, and validator must read and write the same contract.
- Validate unique highlight IDs, nonblank names, nonempty member lists, unique member IDs, and that every member refers to an existing graph node or timeline clip.
- CLI authoring must support creating, editing, listing, and removing highlights and their members. Invalid edits must fail before replacing the graph file.
- The editor must provide a discoverable Highlights control in or beside the Scene graph toolbar and a clear way to author and manage the records.
- Selecting a group immediately shows its visual emphasis. Choosing **None** clears the current step; do not add a separate show/hide toggle.
- Show a persistent yellow line or marker on the **Highlights** picker whenever `highlights.length > 0`. Hide it when the array is empty.
- Display the active group's name, description, position in the sequence, and member IDs in a graph-side teaching panel. Provide **Previous** and **Next** navigation through the saved array order, disabling navigation at either end.
- Treat the group array order as the lesson order. Authors can create focused steps that explain one node, a small connected construction, or one transition at a time instead of emphasizing the entire graph as a single group.
- When shown, a group emphasizes all member cards and the relevant internal data and animation links. Keep nonmembers visible at reduced emphasis so the surrounding graph remains understandable.
- Highlighting is a view action. It must not change selection, connections, node values, animation timing, output, or rendered pixels. Normal selection and Inspector editing continue to work.
- Support overlapping highlights. Only one group is active at a time; activating another replaces the current highlight, and a clear action restores the ordinary graph view.
- Highlight controls and cards remain keyboard accessible, with visible focus and accessible names. Do not communicate membership through color alone.
- Pattern recommendations use a local, inspectable source of known patterns. Match by stable library refs and typed link/target structure, not project-specific instance names or canvas positions. Ignore property differences unless a pattern explicitly documents them.
- Store shared patterns as repository-owned JSON records in a dedicated pattern catalog (proposed location: `library/patterns/`). Records describe reusable graph structure; they are not executable library entries or project graphs. A record can refer to NODE, ELM, and ANM definitions, and can mark required structure for a partial match.
- Pattern matching must account for atomic nodes, ELM instances and their internal node/link structure, and ANM instances with their target relationships. A partial pattern can match a required subset of that structure without depending on instance names or canvas layout.
- Curate patterns explicitly from reusable library definitions and approved examples. Never make production project highlights shared automatically; promotion must remove project-specific names, values, assets, and other data that are not part of the reusable structure.
- A recommendation states what matched and what it proposes. It never adds, removes, or reconnects entries without an explicit user action.
- Keep pattern recognition deterministic and local. No network calls, remote learning, or automatic scanning of arbitrary project folders.

## Boundaries

- Do not change the renderer, scene output, pixel behavior, animation evaluation, or media export for highlighting.
- Do not turn highlights into graph containers, collapsible groups, new node kinds, or saved canvas layouts.
- Do not infer that adjacent nodes are a reusable pattern without an explicit known example or library definition.
- Do not make pattern records a fourth executable library entry kind. Keep the pattern catalog as separate structural metadata that references existing NODE, ELM, and ANM definitions.
- Do not automatically rewrite a graph after a recommendation, and do not add AI or network dependencies.
- Do not make a project graph depend on a pattern catalog to render or validate.

## Implementation phases

1. **Data contract and compatibility.** Confirm the `highlights` record shape, member-ID rules, graph schema-version treatment, load normalization, and deletion/rename behavior. Verify older graphs remain readable and new graphs receive an empty collection.
2. **CLI and validation.** Add commands for authoring and inspecting highlights. Validate names and membership against node and timeline IDs, preserve atomic writes, and document examples in the CLI guide.
3. **Editor authoring and focus.** Add a Highlights picker and group editor. Support creating a group from chosen graph entries, editing its label or description, and removing it. Clicking a name highlights its members and their relationships without taking over ordinary card selection.
4. **Shared pattern catalog and recommendations.** Define the JSON record format and repository location for curated structural patterns. Represent stable NODE/ELM/ANM references, typed links, animation targets, and required structure for partial matches. Seed it with a small set of reviewed patterns based on existing `ELM` definitions and approved sample graphs. Add local matching for complete and partial graph structures. Present the matched pattern, evidence, and a useful next action in Library or another clearly discoverable editor surface. Keep all graph changes behind an explicit user action.
5. **Review and documentation.** Exercise old and new graphs, overlapping groups, deleted members, animation membership, keyboard navigation, and recommendations. Update the CLI and desktop guides and document where curated recommendation examples live.

## Acceptance checks

- A graph created by the CLI contains an empty `highlights` array. Existing graphs without that field open and validate as having no highlights.
- The CLI can create, inspect, revise, and remove a named highlight. Validation rejects duplicate IDs or members, blank names, empty member lists, and missing graph-entry references without damaging the file.
- Removing or renaming a node or timeline entry leaves highlight membership valid according to the documented cleanup rule.
- The editor can create and manage highlights over nodes, elements, and animation clips.
- A persistent yellow line or marker on the **Highlights** picker is visible when the graph has saved highlight records and absent when the array is empty.
- Clicking a highlight name activates that group and shows its emphasis. Unrelated graph entries recede while remaining visible.
- The selected group's description and member IDs are visible with its step number. Previous and Next navigate in saved array order, and are disabled at the first and last steps respectively.
- Choosing **None** clears the active group and restores the ordinary graph appearance without deleting saved records.
- Activating a highlight does not alter graph selection, Inspector values, graph data, preview pixels, or output. Selecting an entry after activating a highlight continues to work normally.
- Keyboard users can reach, activate, and clear highlights and can identify highlighted membership without relying on color alone.
- A curated complete pattern and partial pattern produce a local recommendation that names the evidence and proposed next step. Dismissing or ignoring it leaves the graph unchanged; accepting an action performs only the stated edit.
- Shared recommendation patterns are stored as structural JSON records in the repository catalog and can describe NODE, ELM, and ANM relationships without copying project assets or whole production graphs.
- Recommendation matching does not depend on node instance IDs, display names, or editor layout and makes no network requests.
- Documentation explains the JSON shape, CLI authoring, editor interaction, legacy graph behavior, recommendation source, and limits.

## Implementation decisions

- Groups use one `members` list for node, element, and animation instance IDs, in authored order.
- The first catalog records describe grain patches and transform motion. Partial matches suggest one missing node, typed link, or animation. Complete matches explain the recognized structure and name a reusable element when one exists.
- The editor uses a name, description, and member checklist form. The picker, step navigation, checklist, and graph cards remain keyboard reachable.
- Shared patterns are curated repository JSON records. A project's highlights do not automatically enter this catalog.

## Implementation result

- New graphs serialize `highlights: []`; older graphs gain an empty array in memory. Graph validation checks IDs, names, descriptions, and member references.
- CLI highlight commands edit through the existing validation and atomic save path. Removing an entry cleans up its groups, and unpacking an element remaps its membership to child nodes.
- The Scene graph toolbar provides a named picker, authoring controls, and a yellow saved-data marker on the picker. A teaching strip displays the active step description and member IDs, with Previous/Next navigation. Emphasis includes member cards and links between members.
- `library/patterns/` stores pinned structural examples. `suggest FILE` returns evidence and a single next action; the Library displays and can apply that action.

## Related documents

- [Scene graph node visuals](TASK-ORDER_SCENE_GRAPH_NODE_VISUALS.md)
- [Procedural node scope and properties](TASK-ORDER_PROCEDURAL_NODE_SCOPE_AND_PROPERTIES.md)
- [CLI and graph format](../../cli/README.md)
- [Desktop editor guide](../../gui/README.md)
- [Node capabilities](../NODE_CAPABILITIES.md)
