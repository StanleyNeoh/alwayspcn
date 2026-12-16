# 13: Recover a failed publication

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 10, 12

[Parent spec](../spec.md) · Stories 29, 30, 31, 32 · [Delivery plan](../map.md)

## What to build

Let an authorized operator recover a failed refresh while readers keep a permitted publication.

## Acceptance criteria

- [x] Exercise refresh, retry, backfill, suspend and resume through the admin workflow. Link to execution logs and handle Airflow downtime.
- [x] Demonstrate rollback of retained compatible versions. Reject expired, unauthorized or incompatible versions and partial groups.
- [x] Audit privileged changes and show the outcome without storing secrets. Distinguish failure, staleness and expiry.

## Comments

## Answer

[Recovery](../../../web/admin/README.md) passed with disposable PostGIS, a scheduler simulator and an Airflow backfill DAG run. Live scheduler mutation needs credentials. Rollback serves eligible complete Tracks packages and leaves the separately reviewed graph pinned.
