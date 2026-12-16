# 29: Reroute after sustained deviation

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 16, 27

[Parent spec](../spec.md) · Stories 35, 44, 45, 47 · [Delivery plan](../map.md)

## What to build

Recover from an actual departure while keeping the chosen route preferences.

## Acceptance criteria

- [ ] Replay brief jitter and sustained departures. Only sustained deviation or a verified invalidation initiates replanning.
- [ ] Keep weights, mode, remaining stops when present and execution consent. Handle failed recalculation without inventing paths.
- [ ] Verify repeated observations do not cause a reroute loop and a new closure cannot be ignored.

## Comments
