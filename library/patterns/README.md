# Shared graph patterns

Each JSON file in this directory describes one reviewed graph construction for local recommendations. This is a data catalog, not a fourth executable library entry kind. Project `highlights` remain in their owning `scene.graph.json` files and are never imported automatically.

`nodes` assigns local aliases to pinned NODE or ELM definitions. `links` connects those aliases through named ports. `animations` assigns pinned ANM definitions to target aliases. An optional `element` and `elementVersion` identify a reusable packed form. A record contains graph structure and explanatory text, without project assets, instance names, or render values.

`node cli/main.js patterns` lists the records. `node cli/main.js suggest FILE` compares them with the current graph. A partial match suggests one missing node, connection, or animation, in that order. A complete match reports the recognized structure. Packed elements are inspected through their pinned internal nodes and links. Suggestions are evidence for the author to review; only accepting an action edits the graph. Matching uses exact definition versions and port names. It does not compare property values, infer unrelated patterns, or scan other projects.

To add a pattern, curate a reusable subgraph from an approved example or library definition, give every entry a stable ref and version, and describe its typed links and animation targets. Keep the record small enough that its suggested next step is clear.
