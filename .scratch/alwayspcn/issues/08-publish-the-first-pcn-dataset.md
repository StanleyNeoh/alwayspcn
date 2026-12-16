# 08: Publish the first PCN dataset

Triage: ready-for-agent
Status: open
Type: implementation
Blocked by: 05

[Parent spec](../spec.md) · Stories 21, 23, 27, 30, 32 · [Delivery plan](../map.md)

## What to build

Run a permitted PCN source through ingestion and validation to a readable publication.

## Acceptance criteria

- [ ] Derive orchestration and registry metadata from a version-controlled operational definition. Demonstrate local sample execution and an Airflow run.
- [ ] Expose version, schema, lineage, attribution, use rights and qualitative assessment. Reject incompatible or unlicensed outputs.
- [ ] Replay a malformed input and verify the previous version remains available with Airflow stopped.

## Comments
