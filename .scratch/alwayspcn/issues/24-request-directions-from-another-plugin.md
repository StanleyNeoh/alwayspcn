# 24: Request directions from another plugin

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 07, 15, 20

[Parent spec](../spec.md) · Stories 4, 18, 19, 20 · [Delivery plan](../map.md)

## What to build

Offer Directions on an eligible feature using the public action contract.

## Acceptance criteria

- [x] Open Routing with the selected destination from a search result or feature. Use a representative fixture provider if discovery data awaits approval.
- [x] Remove the action on revocation. Verify no private imports, renderer handles or provider-specific shell branches are needed.
- [x] Restore focus and release temporary markers on cancellation. Test a substitute provider and unavailable dependencies.

## Comments

## Answer

Directions opens Routing from the eligible Lornie search result via public place actions. Browser checks cover revocation, provider replacement, unavailable actions and keyboard cancellation with focus and marker cleanup.
