# Three.js Scene Builder

A standalone project for AI- and human-driven Three.js scene authoring through a CLI and reusable graph library.

## Goal

Scene authors should use CLI operations to search the library, create and edit a project-owned graph JSON, validate it, and render stills or timed output. A scene should not need a custom JavaScript or HTML file. The CLI and renderer own the implementation details.

The planned reusable graph model has three levels:

- **Nodes (`NODE-...`)** are atomic operations with typed ports and editable properties.
- **Elements (`ELM-...`)** are reusable visual subgraphs built from nodes.
- **Animations (`ANM-...`)** are reusable time-driven graphs or tracks attached to compatible element properties.

## Repository layout

```text
cli/                  # planned CLI, shared runtime, and renderer
gui/                  # planned Tauri desktop client, implemented after the CLI
library/
  nodes/              # atomic node definitions
  elements/           # reusable visual subgraphs
  animations/         # reusable motion graphs and tracks
docs/TASKS/           # task orders
```

The [Three.js CLI task order](docs/TASKS/TASK-ORDER_THREEJS_CLI.md) records the workflow, data model, implementation phases, and acceptance checks.

## Relationship to VPS

The [Video Production System repository](https://github.com/letterp2025/video-production-system) owns video-project workflows and project data. This repository is intended to own the reusable Three.js toolchain and library. VPS may consume versioned outputs from this project after a separate integration is designed.

The first planned element example, `ELM-noise-grain`, currently lives in VPS. Its source will be migrated as one canonical entry when the library format is ready; do not maintain a duplicate implementation in both repositories.

## Status

Planning only. This repository currently contains project documentation and the task order. No CLI, graph schema, node library, renderer, or GUI has been implemented.
