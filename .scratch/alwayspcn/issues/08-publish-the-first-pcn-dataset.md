# 08: Publish the first PCN dataset

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 05

[Parent spec](../spec.md) · Stories 21, 23, 27, 30, 32 · [Delivery plan](../map.md)

## What to build

Run a permitted PCN source through ingestion and validation to a readable publication.

## Acceptance criteria

- [x] Derive orchestration and registry metadata from a version-controlled operational definition. Demonstrate local sample execution and an Airflow run.
- [x] Expose version, schema, lineage, attribution, use rights and qualitative assessment. Reject incompatible or unlicensed outputs.
- [x] Replay a malformed input and verify the previous version remains available with Airflow stopped.

## Comments

## Answer

[Replay the publication and Airflow run](../../../pipelines/README.md). The manual DAG and local publisher shared one reviewed NParks Tracks definition. All 2,765 connector features remained available after malformed input with Airflow stopped. Five PostGIS tests cover publication, rights, compatibility, rollback, spatial reads and freshness. Review new inputs manually. The local 30/90-day warning and expiry thresholds are provisional.
