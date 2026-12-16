# 20: Control plugin access and dependencies

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 11

[Parent spec](../spec.md) · Stories 9, 10, 11, 12, 17, 18, 20 · [Delivery plan](../map.md)

## What to build

Browse one flat library, approve required activations together and manage guest defaults through protected controls.

## Acceptance criteria

- [x] Show audience, platforms, extensions and required versus optional data and plugins. Reject cycles and incompatible or inaccessible transitive requirements.
- [x] Confirm user deactivation with affected dependents. Leave optional providers off unless selected. Isolate failures and remove revoked views immediately.
- [x] Verify admin audit, separate global availability and guest defaults, mandatory guest routing outside suspension, and server checks for APIs, tiles and protected datasets.

## Comments

## Answer

[Plugin controls](../../../web/accounts.md) include dependency confirmation, audited availability, server authorization and revocation. Passed 35 Chromium checks. The prototype assumes a single application server. Google administrator writes remain unverified.
