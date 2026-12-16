# Connected northeast planning trial · 16 December 2026

**Private desktop study only.** This [gate](gate.md#connected-northeast-planning-trial--16-december-2026) permits testing routing on one connected component. Hold navigation, external distribution and national expansion. See [launch and previews](../prototype/README.md), [rights review](osm-trial-rights.md) and [raw measurements](connected.txt).

## Network and independent replay

Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [manifest](../../pipelines/osm.json) pins the 12 December BBBike Singapore extract downloaded 16 December. The [builder](../../pipelines/osm.py) retains whole eligible ways within the window and the largest component by node count. It requires explicit walking and cycling access and drops ways in restriction relations. Segments sharing a mapped node can join subject to grade and crossing checks. Coordinate proximity never creates a junction. See the gate for specific bridge and construction decisions.

The 584,081-byte publication contains 1,906 nodes, 3,850 directed edges and 212 source ways. NetworkX confirmed strong connectivity. Counted once per physical segment, the trial covers 43.064 km. Of that, 17.712 km carry leisure=park_connector or a name ending in “Park Connector”. Remaining status is unknown. This heuristic can miss connectors and include mislabeled paths. It differs from the NParks classification in trial 32.

The table uses the example endpoints in [the planner](../../web/routing/connected.ts). Distances are calculated along the mapped geometry. Both modes have identical eligibility. Positive connector preference halves the score per marked metre and leaves unknown metres at full cost.

| Journey | Neutral distance | Prefer PCN distance | Marked on preferred path |
| --- | ---: | ---: | ---: |
| Hougang to Punggol | 9,764.6 m | 9,764.6 m | 9,569.2 m |
| Hougang to Sengkang | 3,714.4 m | 3,714.4 m | 3,187.6 m |
| Sengkang to Punggol | 7,170.1 m | 7,170.1 m | 6,447.9 m |
| Punggol coast | 1,741.3 m | 2,050.5 m | 2,018.7 m |

The explicit Sengkang waypoint gives 10,884.6 m. On the coast, the shorter route has 695.8 m marked. Its preference score is 1,393.4 against 1,041.2 for the longer route. At 50% tolerance both appear with Prefer PCN.

## Overlap and review

The [offline check](connected.py) verifies all input digests and projects geometry to Singapore SVY21 (EPSG:3414). It divides each undirected graph segment into portions up to 5 m long and counts source records within 5 m of each midpoint. Totals approximate graph metres, with every portion counted once per row. Rows can overlap. Small differences from routing lengths follow from the projection. Multiple hits include parallel paths, junctions and split records.

| Comparison | One nearby record | Several nearby records |
| --- | ---: | ---: |
| NParks Tracks park connectors | 3,756.9 m | 146.7 m |
| URA PCN | 7,414.1 m | 23.1 m |
| URA cycling planned | 7,577.4 m | 148.4 m |
| URA cycling existing | 1,100.2 m | 21.2 m |

**Review cycling access along Serangoon and Sungei Pinang.** About 144.9 m are near NParks records with ALLOW_CYCLING=N. The [review list](connected.txt) pairs OSM way and Tracks OBJECTID. Hougang–Punggol and Sengkang–Punggol each encounter 38.6 m near these records. The other two examples have zero flagged metres by this test. Proximity cannot resolve separate carriageways or establish permission. Compare signs, path sides, junctions, dismount rules and current closures in the field before considering navigation. Check uncertain classifications and missing branches separately. Planned infrastructure may run alongside a present path. No status, geometry, scoring or access decisions flow from the comparison into the OSM publication.

## Reproduce

Build the graph with the [pipeline instructions](../../pipelines/README.md). Use the pinned Tracks and URA inputs from the corresponding manifests. From the repository root run

```sh
uv run docs/research/connected.py "$APCN_GRAPH_DIRECTORY/$ALWAYSPCN_PUBLIC_GRAPH.json" "$TRACKS_FILE" "$URA_CONNECTORS_FILE" "$URA_CYCLING_FILE"
cd web
bun test routing/connected.test.ts
uv run mapping/trial.py
```

The last check needs the read-only overlay connection and Playwright Chromium. Repeat the review on refresh. The versioned graph download must remain accessible for all active results. No physical devices or field journeys were verified.
