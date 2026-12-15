# Issue tracker: Local Markdown

Issues and specs for this repo live as Markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`.
- Implementation issues are individual files at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`.
- Record the triage label in a `Triage:` line near the top of each issue; use `Status:` for claim or resolution state.
- Append comments and conversation history under `## Comments`.

## Publishing and fetching

To publish, create a file under `.scratch/<feature-slug>/`, creating the directory if needed. To fetch a ticket, read its referenced path.

## Wayfinding operations

- Store the map at `.scratch/<effort>/map.md`.
- Store child tickets at `.scratch/<effort>/issues/NN-<slug>.md`.
- Record ticket type in `Type:` and claim or resolution state in `Status:`.
- Record dependencies in `Blocked by: NN, NN`. A ticket is unblocked when all listed tickets are resolved.
- Select the first numbered open, unblocked, unclaimed ticket.
- Claim it by setting `Status: claimed` before work.
- Resolve it by appending `## Answer`, setting `Status: resolved`, and adding a gist and link to the map's Decisions-so-far.
