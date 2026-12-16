# 17: Compare distinct route alternatives

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 16

[Parent spec](../spec.md) · Stories 38, 39 · [Delivery plan](../map.md)

## What to build

Let a planner choose a score tolerance and compare up to three materially different eligible routes.

## Acceptance criteria

- [ ] Always include an optimum. At best score 100 and tolerance 20 percent include 120 and exclude 121.
- [ ] Suppress near-duplicates using measured overlap criteria. Return fewer options if needed. Apply no distance cap.
- [ ] Selecting a result updates the geometry and comparison details while preserving preferences.

## Comments
