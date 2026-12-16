# 06: Prototype the guest map as a plugin

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 05

[Parent spec](../spec.md) · Stories 1, 2, 8, 18 · [Delivery plan](../map.md)

## What to build

Launch a runnable responsive map through a registered Mapping Plugin so the owner can evaluate the first visible experience.

## Acceptance criteria

- [ ] Start with a failing browser test for the configured default workspace. Open on Singapore without login or routing initialization. Show attributed tiles, zoom, orientation and permission-aware locate.
- [ ] Demonstrate replacement with a test workspace using ordinary registration. Keep renderer dependencies out of the shell. Run the slice with fixtures and CI without Airflow.
- [ ] Provide launch instructions, desktop and phone-sized previews and a short walkthrough. Record feedback or pending review before treating later UI choices as settled.

## Comments
