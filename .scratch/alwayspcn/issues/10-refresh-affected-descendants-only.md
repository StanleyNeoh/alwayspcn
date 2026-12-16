# 10: Refresh affected descendants only

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 08

[Parent spec](../spec.md) · Stories 24, 25, 26, 27 · [Delivery plan](../map.md)

## What to build

Propagate a meaningful upstream change through a derived publication while preserving unrelated outputs.

## Acceptance criteria

- [ ] Reject cycles, missing dependencies and incompatible schemas. Derive depth without blocking independent branches. Record exact compatible inputs and stricter synchronization rules.
- [ ] Test timestamp-only changes, processor and validation changes, forced builds, reviewed correction survival and deterministic outputs.
- [ ] Coalesce overlapping events, retain changes arriving during work and verify idempotent retries and timely urgent updates.

## Comments
