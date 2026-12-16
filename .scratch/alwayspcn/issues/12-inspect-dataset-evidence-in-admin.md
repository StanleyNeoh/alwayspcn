# 12: Inspect dataset evidence in admin

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 08, 11

[Parent spec](../spec.md) · Stories 27, 28 · [Delivery plan](../map.md)

## What to build

Open the protected web console at Datasets and trace one published version to its source.

## Acceptance criteria

- [ ] Reject non-admin access at UI and API. Show Sources, Datasets and authorized Airflow links without exposing secrets.
- [ ] Inspect schema, permitted samples or spatial previews, quality evidence, licensing, actual lineage and version history.
- [ ] Distinguish latest check, last change and freshness. Mark unverified connections in admin only. Preserve inspection during scheduler outages.

## Comments
