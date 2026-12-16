# 22: Save and recover plugin objects

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 11, 16

[Parent spec](../spec.md) · Stories 14, 15, 16 · [Delivery plan](../map.md)

## What to build

Save a place, route and named Routing Profile through a shared Saved interface.

## Acceptance criteria

- [x] Guests can adjust preferences temporarily. Saving prompts sign-in. Cancelling preserves current work.
- [x] Rename, duplicate and synchronize a profile. Restore saved content after eligible plugin reactivation without leaking data while access is revoked.
- [x] Verify cross-account isolation and logout cleanup through API and browser workflows.

## Comments

## Answer

Saved objects and profiles require account and plugin authorization. Restored plans recalculate only on request with device settings. Browser checks used simulated sessions and storage.
