# Shared path components · 16 December 2026

Private offline research for ticket 35. Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Retain the [connected trial](connected.md) restrictions and hold expanded service.

The [ranked inventory](components.csv) contains 2,429 separate components with 40,671 graph nodes, 38,430 undirected segments and 756.583 km in aggregate. Only 136 components reach 1 km. Another 309 consist of just one segment. The largest by length covers 43.064 km (5.7%), matching the northeast trial. The next two cover 9.324 km and 9.132 km. For example, node 1754662917 in the first component cannot reach 5235267854 in the second on this graph. Never route across ranks.

Each row counts distinct source ways within that component and gives one example way and graph node. A way can split across components. Length sums the ingest estimates once per bidirectional segment, including branches. It measures network extent, with no claim of survey precision or end-to-end route length. Shared paths include unclassified paths. These figures cannot establish national PCN coverage.

## Method and limits

The [audit](../../pipelines/audit.py) verifies the [pinned 12 December BBBike extract](../../pipelines/osm.json) and uses the northeast ingest rules across the open longitude interval (103.59, 104.10) and latitude interval (1.16, 1.48). This rectangle can include neighbouring territory and omit offshore areas. Ways with even one missing or out-of-window coordinate drop out entirely. Both extract and window boundaries may fragment routes.

Only explicit shared access survives. The graph uses mapped node identities with the existing crossing and grade filters. Planned overlays supply no links. Proposed and construction ways are excluded. No proximity joins or gap repairs were attempted. The offline audit removes both directions of [six duplicate node pairs](duplicates.txt) pending review. Publication continues to reject duplicates. Gaps may reflect these exclusions, access restrictions, incomplete mapping or actual disconnection. Check each in the field before relying on a connection.

## Replay from repository root

Use the pinned file as OSM_FILE and a cached osmium 4.4.0 environment. The optional graphs directory receives raw graphs for the first twenty ranks, outside publication storage.

```sh
uv run --offline --no-project --with osmium==4.4.0 python -m pipelines.audit "$OSM_FILE" --graphs /tmp/35graphs > /tmp/components.csv 2> /tmp/duplicates.txt
diff docs/research/components.csv /tmp/components.csv
diff docs/research/duplicates.txt /tmp/duplicates.txt
```

The [ingest tests](../../pipelines/test_osm.py) with OSM_FILE set also replay the original northeast publication and verify its unchanged SHA-256 digest against [the trial record](connected.txt).
