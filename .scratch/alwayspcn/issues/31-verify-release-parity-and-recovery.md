# 31: Verify release parity and recovery

Triage: ready-for-agent
Status: open
Type: verification
Blocked by: 21, 22, 23, 24, 25, 30

[Parent spec](../spec.md) · Stories 8, 13, 16, 20, 32, 48 · [Delivery plan](../map.md)

## What to build

Produce a release decision supported by client parity and operational recovery evidence.

## Acceptance criteria

- [ ] Walk eligible plugin workflows across web, Android and iOS, including saved data, directions, authorization, consent and device-specific capabilities.
- [ ] Exercise backup restoration, monitoring, alerts, credentials handling and an outage runbook. Check accessibility, cost, performance, licensing, attribution and privacy obligations.
- [ ] Document unresolved issues, measured outcomes and deployment and rollback instructions. Require explicit resolution of release blockers before launch.

## Comments

The isolated recovery rehearsal succeeded and the release decision is hold. See docs/research/release.md for restoration evidence, simulated alerts, unresolved operational checks and the rollback procedure. Pending ticket 30, device parity, real provider checks and explicit release clearance.

16 December 2026 · The repeated recovery drill restored matching documents and publication state in 0.974 seconds of pg_restore time. Device evidence, provider verification and launch authorization remain pending. See [release evidence](../../../docs/research/release.md).
