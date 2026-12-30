# Shared path components · 16 December 2026

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

Private offline research for ticket 35. Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Retain the [connected trial](connected.md) restrictions and hold expanded service.

The [ranked inventory](components.csv) contains 2,429 separate components with 40,671 graph nodes, 38,430 undirected segments and 756.583 km in aggregate. Only 136 components reach 1 km. Another 309 consist of just one segment. The largest by length covers 43.064 km (5.7%), matching the northeast trial. The next two cover 9.324 km and 9.132 km. For example, node 1754662917 in the first component cannot reach 5235267854 in the second on this graph. Never route across ranks.

Each row counts distinct source ways within that component and gives one example way and graph node. A way can split across components. Length sums the ingest estimates once per bidirectional segment, including branches. It measures network extent, with no claim of survey precision or end-to-end route length. Shared paths include unclassified paths. These figures cannot establish national PCN coverage.

## Method and limits

The [audit](audit.py) verifies the [pinned 12 December BBBike extract](fixtures/osm.json) and uses the northeast ingest rules across the open longitude interval (103.59, 104.10) and latitude interval (1.16, 1.48). This rectangle can include neighbouring territory and omit offshore areas. Ways with even one missing or out-of-window coordinate drop out entirely. Both extract and window boundaries may fragment routes.

Only explicit shared access survives. The graph uses mapped node identities with the existing crossing and grade filters. Planned overlays supply no links. Proposed and construction ways are excluded. No proximity joins or gap repairs were attempted. The offline audit removes both directions of [six duplicate node pairs](duplicates.txt) pending review. Publication continues to reject duplicates. Gaps may reflect these exclusions, access restrictions, incomplete mapping or actual disconnection. Check each in the field before relying on a connection.

## Replay from repository root

Use the pinned file as OSM_FILE and a cached osmium 4.4.0 environment. The optional graphs directory receives raw graphs for the first twenty ranks, outside publication storage.

```sh
uv run --offline --no-project --with osmium==4.4.0 python -m docs.research.audit "$OSM_FILE" --graphs /tmp/35graphs > /tmp/components.csv 2> /tmp/duplicates.txt
diff docs/research/components.csv /tmp/components.csv
diff docs/research/duplicates.txt /tmp/duplicates.txt
```

## Routing replay on the twenty longest components

The [trial record](connected.txt) preserves the northeast publication identity. The [score comparison](routing/replay.txt) used NetworkX on two successive farthest nodes in each component and mode. It compared minimum distance and a score with marked PCN metres at half cost, within 0.001. The old solver and replay harness have been retired. See [independent graph checks](../../pipelines/national.md#check-a-published-graph) for the current method.

Initially 72 of 80 requests passed. Both profiles in both modes on ranks 4 and 5 exceeded the combination limit without any waypoints. An eight-fork synthetic trip reproduced this. Single-leg overflow now switches to Dijkstra. All 80 scores match, including a rank 4 detour from 6,056.539 to 6,057.592 m under Prefer PCN. All four requests across ranks 1 and 2 on their disjoint union failed with a disconnected-path error as required.

These checks established sampled best scores only. Alternative discovery was heuristic and multi-leg enumeration retained a combination limit. This replay cannot establish physical access, snapping accuracy away from nodes or readiness for expanded service.

## Inspect the networks

[Desktop preview](../prototype/networks-desktop.png) · [Mobile preview](../prototype/networks-mobile.png)

This offline figure shows the twenty longest networks in colour and all remaining segments in grey. Select an area to zoom, or filter the twenty to OSM-marked connectors. Names are approximate location cues for this snapshot. Paths without connector evidence disappear in the filtered view. The figure includes a downloadable copy of its plot data. It has no routing, access or planned status authority.

Generate the private figure from the repository root with the same reviewed extract. Keep the output directory dedicated to the research map. Open the resulting HTML locally.

```sh
mkdir -p .temp/atlas
PYTHONPATH=. uv run --offline --no-project --with osmium==4.4.0 python docs/research/plot.py "$OSM_FILE" .temp/atlas/index.html
```
