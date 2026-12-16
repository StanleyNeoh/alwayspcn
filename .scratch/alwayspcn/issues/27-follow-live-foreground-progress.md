# 27: Follow live foreground progress

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 44, 45 · [Delivery plan](../map.md)

## What to build

Start, follow and end a route with foreground location where available.

## Acceptance criteria

- [ ] Replay noisy GPS, uncertain heading, denied permissions and tunnel loss. Show progress and uncertainty without false advances.
- [ ] Pin the journey graph through an update. Warn and stop recommending affected paths when a verified closure arrives.
- [ ] Preserve usable route information during loss of connectivity and restore the workspace on exit.

## Comments
