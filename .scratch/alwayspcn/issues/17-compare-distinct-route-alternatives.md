# 17: Compare distinct route alternatives

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 16

[Parent spec](../spec.md) · Stories 38, 39 · [Delivery plan](../map.md)

## What to build

Let a planner choose a score tolerance and compare up to three materially different eligible routes.

## Acceptance criteria

- [x] Always include an optimum. At best score 100 and tolerance 20 percent include 120 and exclude 121.
- [x] Suppress near-duplicates using measured overlap criteria. Return fewer options if needed. Apply no distance cap.
- [x] Selecting a result updates the geometry and comparison details while preserving preferences.

## Comments

## Answer

[Route comparison](../../../web/routing/README.md) uses an inclusive tolerance and provisional 80% shared-distance cutoff. Eight solver and three browser checks passed. Simple-path enumeration is limited to the small trial.
