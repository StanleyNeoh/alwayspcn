# 38 · Test a pinned riverbank junction in the private planner

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 33, 35, 36

[Spec](../spec.md) · [Gate](../../../docs/research/gate.md#sengkang-riverbank-junction--16-december-2026)

## Acceptance criteria

- [x] Add an opt-in publication for the reviewed Punggol PC junction, preserving the original digest and excluding the construction spur.
- [x] Demonstrate west Sengkang to Punggol with both modes, verified distances and proxy previews. Keep navigation off.

## Comments

The source inspection and independent calculation support a private test while the gap replay is documented in 37.

## Answer

The [trial](../../../docs/prototype/README.md) uses a [versioned correction](../../../docs/research/fixtures/riverbank.json) and expires on 31 December 2026 UTC. Both modes give 5,141.447 m through the junction. The [replay](../../../docs/research/riverbank.txt) records nearby cycling flags. Navigation stays disabled.

32 pipeline tests, 45 web tests, 17 native tests and the connected browser test passed. The three publication tests passed against both digests. Both TypeScript checks passed. Authenticated proxy checks at 1280, 390 and 320 px verified six local calculations without route POSTs. A separate server check matched the same distances and scores for all four mode and preference pairs. No physical device or field verification.
