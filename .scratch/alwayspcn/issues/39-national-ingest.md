# 39 · Build a versioned general Singapore graph from pinned OSM

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 38

[Spec](../spec.md) · [Gate](../../../docs/research/gate.md#arbitrary-singapore-trips--16-december-2026)

## Acceptance criteria

- [x] Publish compact mode-specific connected walking and cycling edges. Respect explicit restrictions, barriers, direction, grade and closure evidence. Preserve way lineage, neutral unknowns, licence, review expiry and existing trials.

## Comments

Owner requested choosing arbitrary points across Singapore. Test at the existing public interfaces. These parallel slices share the graph contract and must pass integrated checks before closure.

## Answer

The pinned OSM build keeps the largest connected network per mode. Vehicle restrictions and walking restrictions at dismount nodes have regression coverage. The pipeline suite passed all 37 tests. See [evaluation and limits](../../../docs/research/singapore.md).
