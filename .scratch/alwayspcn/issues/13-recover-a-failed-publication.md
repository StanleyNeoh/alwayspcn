# 13: Recover a failed publication

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 10, 12

[Parent spec](../spec.md) · Stories 29, 30, 31, 32 · [Delivery plan](../map.md)

## What to build

Let an authorized operator recover a failed refresh while readers keep a permitted publication.

## Acceptance criteria

- [ ] Exercise refresh, retry, backfill, suspend and resume through the admin workflow. Link to execution logs and handle Airflow downtime.
- [ ] Demonstrate rollback of retained compatible versions. Reject expired, unauthorized or incompatible versions and partial groups.
- [ ] Audit privileged changes and show the outcome without storing secrets. Distinguish failure, staleness and expiry.

## Comments
