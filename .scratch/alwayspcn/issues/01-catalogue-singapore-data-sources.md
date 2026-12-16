# 01: Catalogue Singapore data sources

Triage: ready-for-agent
Status: resolved
Type: research
Blocked by: None

[Parent spec](../spec.md) · Stories 21, 22 · [Delivery plan](../map.md)

## What to build

Run repeatable discovery and produce a searchable inventory plus a human report for the planned and candidate plugins.

## Acceptance criteria

- [x] Follow documented pagination and deduplicate stable IDs. Record failures, quotas and inaccessible pages in a partial run.
- [x] Cover the named providers and spatial formats in the spec. Record URLs, sample schema, geometry, coverage, update cadence, permitted uses, costs, confidence and gaps. Keep discovery separate from scheduling.
- [x] Test mixed-format, repeated and failed pages with fixtures. Record live evidence separately and retain only permitted samples.

## Comments

Discovery now reports malformed page data and entries without usable IDs as partial while retaining valid records. Pagination requires a single JSON object on page one. All eight offline checks in `bash test.sh` passed from `docs/research/catalogue`.

## Answer

[Research and reproduction](../../../docs/research/catalogue.md) cover 5,611 distinct IDs, provider gaps and permitted samples. Use NParks Tracks for connectivity evaluation and keep missing permissions unresolved. Four fixture checks passed. Live checks are separate.
