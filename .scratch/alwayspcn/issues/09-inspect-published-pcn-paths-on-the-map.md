# 09: Inspect published PCN paths on the map

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 06, 08

[Parent spec](../spec.md) · Stories 5, 6, 7, 31, 32 · [Delivery plan](../map.md)

## What to build

Load published PCN geometry through a stock overlay plugin using public map and dataset capabilities.

## Acceptance criteria

- [x] Inspect a segment, attribution, legend, freshness and source. Exercise visibility, supported layer order and opacity independently of activation.
- [x] Use bounded spatial requests. Verify that a stopped scheduler leaves eligible data visible. Warn on staleness and restrict expired data.
- [x] Record a reproducible source-to-map walkthrough with a real permitted sample.

## Comments

[Desktop and phone review](../../../docs/prototype/README.md) ready. The final proxy check reopened the versioned Kallang segment and exercised the mobile sheet and local search. Awaiting owner feedback before proceeding.

Owner reported missing connectors including Punggol. [Coverage review](../../../docs/research/gate.md#punggol-coverage-review) identified a source gap. The revised display adds separately attributed indicative Loop segments. Verified Punggol and Kallang through the proxy with Airflow stopped. The review checkpoint remains open.

Owner suggested URA for missing lines and planned versus existing status. [Master Plan comparison](../../../docs/research/gate.md#master-plan-comparison) supports separate switches for both datasets. Only Cycling Network supplies those statuses. The review checkpoint remains open.

Owner requested status filters and research on overlap. [Replay and section evidence](../../../docs/research/pcn-status-sources.md) support reversible status presets, whole-feature URA reconciliation and a separate conflict category. Verified 8 publication tests, 2 HTTP tests, 27 browser checks and the conflict through the authenticated proxy at desktop and phone widths. No automatic PCN status transfer or access inference.

Owner approved section reconciliation. [First three corridors](../../../docs/research/pcn-status-sources.md#section-review) have versioned source evidence. Existing PCN and Planned PCN isolate reviewed records. Verified 9 publication, 2 HTTP and 28 browser tests plus live proxy inspections. Keep the routing hold and the remaining backlog provisional.

## Answer

[Reproduce the source-to-map walkthrough](../../../web/pcn/README.md). A registered stock plugin uses a scoped dataset reader and Mapping's public line contract. The live read-only PostGIS check found Kallang 15043 with Airflow stopped. At 320 × 568, Chromium displayed its source-reported permissions, publication and attribution. Verified TypeScript, two HTTP tests and 24 browser checks, including proxy links, layer controls and a simulated expiry. Classic OSM embeds its labels and cannot reorder them.
