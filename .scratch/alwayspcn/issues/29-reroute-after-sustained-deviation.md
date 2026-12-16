# 29: Reroute after sustained deviation

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 16, 27

[Parent spec](../spec.md) · Stories 35, 44, 45, 47 · [Delivery plan](../map.md)

## What to build

Recover from an actual departure while keeping the chosen route preferences.

## Acceptance criteria

- [x] Replay brief jitter and sustained departures. Only sustained deviation or a verified invalidation initiates replanning.
- [x] Keep weights, mode, remaining stops when present and execution consent. Handle failed recalculation without inventing paths.
- [x] Verify repeated observations do not cause a reroute loop and a new closure cannot be ignored.

## Comments

## Answer

Rerouting requires three accurate off-route fixes spanning eight seconds or a verified withdrawal. Replay and browser checks cover remaining waypoints, failure, opt-out, loop prevention and closure races. A server graph change requires a new plan. Thresholds remain provisional.
