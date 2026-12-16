# 19: Recover from interrupted routing and opt into server calculation

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 41, 42, 43 · [Delivery plan](../map.md)

## What to build

Recover safely on a constrained device and let the user explicitly select server calculation.

## Acceptance criteria

- [x] Simulate interruption with cached data. Reopen the map without automatic retry and offer local retry, cancel or explicit server opt-in.
- [x] Verify per-device guest and signed-in choices, revocation and identical eligibility and optimal score on shared fixtures. Never switch silently.
- [x] Test server failure and loss of connectivity. Discard precise inputs after use and exclude them from logs, analytics and traces.

## Comments

## Answer

[Calculation and recovery](../../../web/routing/README.md) support device consent and interruption detection with browser storage. Server requests require explicit consent and accept up to 32 intermediate stops. Four targeted Chromium checks passed.
