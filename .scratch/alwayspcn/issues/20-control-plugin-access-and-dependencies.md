# 20: Control plugin access and dependencies

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 11

[Parent spec](../spec.md) · Stories 9, 10, 11, 12, 17, 18, 20 · [Delivery plan](../map.md)

## What to build

Browse one flat library, approve required activations together and manage guest defaults through protected controls.

## Acceptance criteria

- [ ] Show audience, platforms, extensions and required versus optional data and plugins. Reject cycles and incompatible or inaccessible transitive requirements.
- [ ] Confirm user deactivation with affected dependents. Leave optional providers off unless selected. Isolate failures and remove revoked views immediately.
- [ ] Verify admin audit, separate global availability and guest defaults, mandatory guest routing outside suspension, and server checks for APIs, tiles and protected datasets.

## Comments
