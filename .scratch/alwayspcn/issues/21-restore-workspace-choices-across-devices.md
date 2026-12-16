# 21: Restore workspace choices across devices

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 09, 20

[Parent spec](../spec.md) · Stories 6, 13, 15, 16 · [Delivery plan](../map.md)

## What to build

Change plugins, pins and layer settings in one client and recover them in another session.

## Acceptance criteria

- [ ] Demonstrate enablement, order, overflow, supported visibility and preferences round-tripping between two clients.
- [ ] Preserve unrelated state after revocation. Do not overwrite existing choices when defaults change. Keep routing execution device-local.
- [ ] Test logout and stale configurations against current eligibility and platform support.

## Comments
