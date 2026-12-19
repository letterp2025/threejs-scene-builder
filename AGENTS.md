# Three.js Scene Builder Repository Instructions

## Ownership and data

- This repository owns the planned Three.js CLI/runtime and reusable `NODE`, `ELM`, and `ANM` library.
- VPS owns video-project structures, project manifests, and its workflow integration. Keep project-specific graph files, assets, previews, and renders with their owning video project.
- Treat graph JSON as the only scene-specific editable source. Do not require custom JavaScript or HTML files per scene.
- Keep one canonical copy of each library entry. When migrating an entry from VPS, update its VPS references and remove duplicate implementation sources as part of the migration plan.

## Task orders

- Put repository-wide task orders in `docs/TASKS/` and name them `TASK-ORDER_<CONCISE_TOPIC>.md` with uppercase words separated by underscores.
- A task order should cover objective, workflow, data ownership, requirements, boundaries, implementation phases, acceptance checks, status, and related documents.
- When asked to plan first, document the future behavior without implementing it in the same pass unless implementation is separately requested.

## Git changes

- Commit completed changes before handing work back. Do not push unless requested.
- Keep each commit focused. Leave unrelated changes, generated media, renders, caches, local project files, and secrets untouched.
- Before committing, run relevant checks, inspect `git status --short`, run `git diff --check`, and review staged paths and sizes. Avoid tracking files above 10 MiB without a specific reason.
- Use concise imperative commit messages and verify the successful commit hash.
