# 40 · Route arbitrary points on a compact network

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 38

[Spec](../spec.md) · [Gate](../../../docs/research/gate.md#arbitrary-singapore-trips--16-december-2026)

## Acceptance criteria

- [ ] Snap stops to nearby eligible segments, reject distant points and gaps, solve ordered legs and alternatives using signed preferences. Keep computation local by default and preserve existing graph behavior.

## Comments

Owner requested choosing arbitrary points across Singapore. Test at the existing public interfaces. These parallel slices share the graph contract and must pass integrated checks before closure.
