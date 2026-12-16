# 27: Follow live foreground progress

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 44, 45 · [Delivery plan](../map.md)

## What to build

Start, follow and end a route with foreground location where available.

## Acceptance criteria

- [x] Replay noisy GPS, uncertain heading, denied permissions and tunnel loss. Show progress and uncertainty without false advances.
- [x] Pin the journey graph through an update. Warn and stop recommending affected paths when a verified closure arrives.
- [x] Preserve usable route information during loss of connectivity and restore the workspace on exit.

## Comments

## Answer

Foreground journeys now pin the route and pause on unreliable fixes or affected graph updates. Replay and browser tests cover noise, denial, outages, closure invalidation and exit. Updates check published data only, with no live closure feed.
