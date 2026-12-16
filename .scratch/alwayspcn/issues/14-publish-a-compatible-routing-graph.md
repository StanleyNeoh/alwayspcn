# 14: Publish a compatible routing graph

Triage: ready-for-agent
Status: open
Type: implementation
Blocked by: 08

[Parent spec](../spec.md) · Stories 23, 24, 27, 30, 33, 34 · [Delivery plan](../map.md)

## What to build

Generate a mode-aware graph and compatible attribute artifacts from permitted sources using the publication pipeline.

## Acceptance criteria

- [ ] Retain source geometry and versioned corrections. Validate directed edges, modes, access, closures, crossings and grade separation against known fixtures.
- [ ] Record graph version and compatibility. A failed required member preserves the prior publication group. Omit incompatible optional attributes.
- [ ] Demonstrate licensed retrieval by clients and server, with provenance, integrity and coverage evidence.

## Comments
