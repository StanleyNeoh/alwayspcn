# 21: Restore workspace choices across devices

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 09, 20

[Parent spec](../spec.md) · Stories 6, 13, 15, 16 · [Delivery plan](../map.md)

## What to build

Change plugins, pins and layer settings in one client and recover them in another session.

## Acceptance criteria

- [x] Demonstrate enablement, order, overflow, supported visibility and preferences round-tripping between two clients.
- [x] Preserve unrelated state after revocation. Do not overwrite existing choices when defaults change. Keep routing execution device-local.
- [x] Test logout and stale configurations against current eligibility and platform support.

## Comments

## Answer

[Account workspace](../../../web/accounts.md) restores settings, plugin choices and ordered pins at login or reload. 38 browser checks passed, including the phone layout. Simultaneous saves can overwrite one another.
