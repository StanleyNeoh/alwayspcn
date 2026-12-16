# 15: Plan a walking or cycling route locally

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 06, 14

[Parent spec](../spec.md) · Stories 18, 33, 34, 35, 41, 42, 43 · [Delivery plan](../map.md)

## What to build

Choose map endpoints and travel mode in the Routing Plugin, then show a shortest eligible route on the map.

## Acceptance criteria

- [ ] Use public map capabilities for selection, route drawing and cleanup. Repeat with a substitute provider. Removing Routing preserves the map and other layers.
- [ ] Reject prohibited edges, distant snaps and disconnected endpoints. Show distance, time, geometry, graph version and warnings.
- [ ] Keep settings accessible before graph loading. Show transfer progress, use compatible permitted cached inputs when possible and send no server calculation request.

## Comments
