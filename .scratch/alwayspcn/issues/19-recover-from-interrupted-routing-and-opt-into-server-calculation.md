# 19: Recover from interrupted routing and opt into server calculation

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 41, 42, 43 · [Delivery plan](../map.md)

## What to build

Recover safely on a constrained device and let the user explicitly select server calculation.

## Acceptance criteria

- [ ] Simulate interruption with cached data. Reopen the map without automatic retry and offer local retry, cancel or explicit server opt-in.
- [ ] Verify per-device guest and signed-in choices, revocation and identical eligibility and optimal score on shared fixtures. Never switch silently.
- [ ] Test server failure and loss of connectivity. Discard precise inputs after use and exclude them from logs, analytics and traces.

## Comments
