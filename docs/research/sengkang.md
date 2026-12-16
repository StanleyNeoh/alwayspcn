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

## Private riverbank experiment

The independent [notice check and gate](gate.md#sengkang-riverbank-junction--16-december-2026) support a separate private planner version. The [official diversion map](https://www.nparks.gov.sg/docs/default-source/activities-doc/srp-track-full-closure-%28updated-28-july-2026%29.pdf) distinguishes the riverbank path from the closed side loop. The trial keeps the loop out. Both through segments, their exact geometry and access tags come from OSM. The offline [component figure](components.md) retains the original split as a baseline.

The [independent replay](riverbank.txt) verifies 52.219 km of shared paths, including 22.207 km marked PCN, using processor `shared-ways-riverbank-v1`. West Sengkang (8204278386) to Punggol (1754669774) measures 5,141.447 m in either mode. Prefer PCN gives the same distance with 3,600.837 m marked. All four original example distances remain unchanged. This graph expires at the start of 31 December 2026 UTC. Review the notice and access before any replacement.

### Cycling access remains unverified

About 122.63 m of the example fall within 5 m of 16 NParks connector records marked ALLOW_CYCLING=N, falling to 46.46 m at 2 m and 27.13 m at 1 m. The nearby records cluster between roughly 2.6 and 3.0 km into the route from the west. Inspect stairs, boardwalks, bridge approaches and the cycle track fragments 4331 and 4332, as well as the works junction separately. These measurements use the [whole-segment method](connected.md#cycling-access-review--16-december-2026). They cannot assign restrictions to adjacent paths or establish safe passage.

### Rebuild

Use the pinned PBF, the [reviewed input files](../../pipelines/README.md) and a read-only PCN_DATABASE_URL. Run from the repository root. Leave earlier graphs in the same directory for versioned downloads.

```sh
export APCN_GRAPH_DIRECTORY="$PWD/.temp/connected"
ALWAYSPCN_PUBLIC_GRAPH="$(uv run pipelines/osm.py "$OSM_FILE" "$APCN_GRAPH_DIRECTORY" --riverbank)" || exit 1
export ALWAYSPCN_PUBLIC_GRAPH
uv run docs/research/connected.py "$APCN_GRAPH_DIRECTORY/$ALWAYSPCN_PUBLIC_GRAPH.json" "$TRACKS_FILE" "$URA_CONNECTORS_FILE" "$URA_CYCLING_FILE"
cd web
bun test routing/connected.test.ts
PORT=3002 bun run dev
```

Omit `--riverbank` and restart with the original digest to restore the earlier trial. The native planner uses the same examples with EXPO_PUBLIC_GRAPH set to the corresponding digest at build time.
