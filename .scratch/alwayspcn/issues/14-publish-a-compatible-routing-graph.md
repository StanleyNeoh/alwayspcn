# 14: Publish a compatible routing graph

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 08

[Parent spec](../spec.md) · Stories 23, 24, 27, 30, 33, 34 · [Delivery plan](../map.md)

## What to build

Generate a mode-aware graph and compatible attribute artifacts from permitted sources using the publication pipeline.

## Acceptance criteria

- [x] Retain source geometry and versioned corrections. Validate directed edges, modes, access, closures, crossings and grade separation against known fixtures.
- [x] Record graph version and compatibility. A failed required member preserves the prior publication group. Omit incompatible optional attributes.
- [x] Demonstrate licensed retrieval by clients and server, with provenance, integrity and coverage evidence.

## Comments

[Research gate 05](../../../docs/research/gate.md) holds graph publication. Before proceeding, document server and client rights for a single-source graph and verify a representative corridor for access and grade separation. Keep engine and delivery choices open until device trials.

The [revised 05 decision](../../../docs/research/gate.md#revised-decision-for-14--16-december-2026) permits a bounded local trial. Limit graph input to the reviewed NParks section. Keep public routing and wider graph distribution on hold.

## Answer

[Lornie publication](../../../pipelines/README.md) is limited to the reviewed 656 m trial. All 20 pipeline tests passed. Integrated client and server read the same 4,118-byte graph b6682e28 with 18 directed edges. No live closure feed or public release.
