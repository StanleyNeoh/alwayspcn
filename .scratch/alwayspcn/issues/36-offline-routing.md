# 36 · Replay routing across Singapore shared-path components

Triage: ready-for-agent
Status: claimed
Type: research
Blocked by: 33

[Spec](../spec.md) · [Plan](../map.md)

## Acceptance criteria

- [ ] Test walking, cycling, neutral and connector preference at the Routing seam over independent component fixtures. Compare with NetworkX and reject cross-component jumps.
- [ ] Preserve findings and hold service changes until review of expansion eligibility.

## Comments

Use temporary outputs from 35 when ready. Work on the replay can run independently of the ingest implementation.

The fourth component exceeded the candidate budget on an ordinary two-point trip. Fix this at the Routing seam, preserving the guard against excessive combinations and existing trial behavior. Repeat the independent comparisons.
