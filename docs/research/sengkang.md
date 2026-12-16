# Sengkang junction · 16 December 2026

Private offline review of [components 1 and 3](components.md). Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [12 December extract](../../pipelines/osm.json) supplies all geometry and tags below.

## Follow Punggol Park Connector south

| From | To | Way | Metres | Bicycle |
|---|---|---|---:|---|
| 1754662917 (northeast) | 1754672451 | [163788346](https://www.openstreetmap.org/way/163788346) | 15.993 | yes |
| 1754672451 | 5184771938 (western Sengkang) | [534666096](https://www.openstreetmap.org/way/534666096) | 7.355 | designated |

Both asphalt cycleways start at the same [untagged node](https://www.openstreetmap.org/node/1754672451) at 1.4005928 N, 103.8875484 E. Follow the first against its digitized direction and the second forward. Both have foot designated, access yes and oneway no. Neither carries bridge, tunnel or layer tags. The mapped movement stays on the same path alignment without a road crossing or change of grade. No source geometry is missing here.

The only other incident way, [952178524](https://www.openstreetmap.org/way/952178524), ends there. It records cycleway construction in Sengkang Riverside Park, a pipe works closure from 16 May 2025, a check on 31 May 2026 and an opening date of 31 August 2026. The construction tag remains. The date alone cannot confirm reopening or establish where fencing ends.

The [ingest](../../pipelines/osm.py) blocks every node touched by highway=construction, even at its endpoint. This removes both segments above. In memory, dropping just that single construction incidence while still excluding the branch restores 23.348 m and merges exactly ranks 1 and 3 plus the junction. The result has 2,307 nodes, 2,328 undirected segments and 52,218.500 m of network. All previous segments survive.

**Baseline decision.** Keep the split on extract evidence alone. Check the works boundary at the fork and verify that both approaches connect past the barrier for walking and riding in both directions without a dismount or diversion. Keep the works branch closed pending separate confirmation. No general construction exception or proximity join follows from this case.

## Replay

Generate the [audit graphs](components.md#replay-from-repository-root) first. Run from repository root with the same OSM_FILE. The [script](sengkang.py) verifies the digest and both baseline graphs, prints all incident ways and the changed segments and writes no graph.

```sh
PYTHONPATH=. uv run --offline --no-project --with osmium==4.4.0 python docs/research/sengkang.py "$OSM_FILE" /tmp/35graphs
```
