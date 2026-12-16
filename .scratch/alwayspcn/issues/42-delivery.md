# 42 · Deliver the private Singapore planner through the Routing plugin

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 38

[Spec](../spec.md) · [Gate](../../../docs/research/gate.md#arbitrary-singapore-trips--16-december-2026)

## Acceptance criteria

- [x] Support versioned graphs, local storage at national size, opt-in server parity and linked downloads. Measure realistic journeys, performance and proxy workflows and record limits.

## Comments

Owner requested choosing arbitrary points across Singapore. Test at the existing public interfaces. These parallel slices share the graph contract and must pass integrated checks before closure.

## Answer

The compressed graph takes 11,012,997 bytes. Local, cached and opt-in server results agreed. Both national publication tests passed and both earlier connected builds passed their three checks. See [evaluation and limits](../../../docs/research/singapore.md).
