# 40 · Route arbitrary points on a compact network

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 38

[Spec](../spec.md) · [Gate](../../../docs/research/gate.md#arbitrary-singapore-trips--16-december-2026)

## Acceptance criteria

- [x] Snap stops to nearby eligible segments, reject distant points and gaps, solve ordered legs and alternatives using signed preferences. Keep computation local by default and preserve existing graph behavior.

## Comments

Owner requested choosing arbitrary points across Singapore. Test at the existing public interfaces. These parallel slices share the graph contract and must pass integrated checks before closure.

## Answer

All 30 reference scores matched. Network tests cover partial links, directions, ordering and alternatives. Three sampled mode and pin combinations were outside the snap radius. See [evaluation and limits](../../../docs/research/singapore.md).
