# Research and verification

## Current checks

- [Graph construction and independent SciPy comparison](../../pipelines/national.md#check-a-published-graph) covers `routing/national.py`, `national.ts` and `pins.ts`.
- [Route checks](../upgrade-verification.md#route-checks) cover `routing/penalties.ts` and `routing/browser.py` with the client and server on the same release.
- [Road coverage](../upgrade-verification.md#road-coverage-against-the-original) uses `routing/roads.py` with the original road file. [Community map coverage](../network-operations.md#community-map) uses the separate authorized guide export.

## Historical studies

For the offline component audit, run `python -m pytest -q docs/research/test_osm.py` from the repository root. The [pinned extract definition](fixtures/osm.json) and study code are kept here so the live publisher does not ship them.

The following studies, their fixture data and text outputs record the decisions and measurements from earlier builds. They include private trials, proposals and release gates. Their operating instructions and test counts do not describe the current app. Use the [maintained guides](../README.md) for setup and deployment.

| Topic | Records |
| --- | --- |
| Sources and rights | [Catalogue](catalogue.md), [provider comparison](providers.md), [OSM trial](osm-trial-rights.md), [PCN statuses](pcn-status-sources.md), [review decisions](gate.md) |
| Routing studies | [Solver comparison](routing.md), [connectivity](connectivity.md), [northeast sources](northeast-sources.md), [connected northeast](connected.md), [components](components.md), [riverbank](sengkang.md), [Singapore trial](singapore.md) |
| Retired review inputs | [Lornie](fixtures/lornie.json), [northeast](fixtures/northeast.json), [riverbank correction](fixtures/riverbank.json). None are applied to the live graph. |
| Prototype and release | [Screenshots](../prototype/README.md), [web beta](web-beta.md), [integration review](integration-review.md), [release rehearsal](release.md) |
