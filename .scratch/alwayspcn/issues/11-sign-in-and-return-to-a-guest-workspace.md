# 11: Sign in and return to a guest workspace

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 06

[Parent spec](../spec.md) · Stories 9, 10, 13, 16 · [Delivery plan](../map.md)

## What to build

Offer contextual Google sign-in and restore the correct workspace on cancellation, success and logout.

## Acceptance criteria

- [ ] Allow guest browsing. Gate restricted actions, direct links and API calls. Use provider-independent identities and established session libraries.
- [ ] Initialize new accounts from stock defaults. Preserve compatible in-progress work and avoid overwriting existing settings.
- [ ] Test cancellation, session expiry and logout on a shared device. Clear account state and restore guest access.

## Comments
