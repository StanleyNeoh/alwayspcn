# 10: Refresh affected descendants only

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 08

[Parent spec](../spec.md) · Stories 24, 25, 26, 27 · [Delivery plan](../map.md)

## What to build

Propagate a meaningful upstream change through a derived publication while preserving unrelated outputs.

## Acceptance criteria

- [x] Reject cycles, missing dependencies and incompatible schemas. Derive depth without blocking independent branches. Record exact compatible inputs and stricter synchronization rules.
- [x] Test timestamp-only changes, processor and validation changes, forced builds, reviewed correction survival and deterministic outputs.
- [x] Coalesce overlapping events, retain changes arriving during work and verify idempotent retries and timely urgent updates.

## Comments

Owner deferred PCN coverage work and approved continuing with incremental refresh. Kept the existing public map version unchanged.

## Answer

[Run the assessments](../../../pipelines/README.md#incremental-pcn-assessments). The publication graph separates cycling permission counts from section review counts. A summary records the exact pair of versions used. Reviewed corrections remain pinned to their source snapshots. Use the CLI, explicit batch refresh or manual Airflow DAG. No periodic source checks were enabled.

On 16 December 2026, 17 publication tests, two HTTP tests and Ruff passed on the integration branch. In an isolated PostGIS copy of the four-source publication, Airflow 3.1.8 run `manual__2026-12-16T11:07:24.346523+00:00` seeded all three reports. Run `manual__2026-12-16T11:08:39.849750+00:00` skipped all three builds. The DAG still evaluates each task.

| Isolated change | Observed builds |
| --- | --- |
| Edit a Tracks update timestamp | None |
| Switch one cycling permission from Y to N | Permissions and summary |
| Edit only a review note | Reviews |
| Supply a nonexistent reviewed ID | Transaction rejected, map retained |

A separate concurrency trial paused derived writes, launched six workers and committed a newer input before releasing the writes. The initial implementation retained a stale count. Per-output locking and rechecking consumed versions converged on 2,389 allowed, 357 prohibited and 19 unknown. A subsequent refresh returned no builds. The full viewport reproduced all 9,694 features, including eight reviewed records, with the same ordered feature checksum before and after the replay. These local checks do not establish production scheduling latency.
