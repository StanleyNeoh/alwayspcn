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

## Cycling access review · 16 December 2026

**Keep the private planning limit.** Two journeys share the same unresolved Sungei Serangoon sites. There is evidence for separate levels at one site and a parallel footpath at the other. Neither finding establishes permission. Keep this review internal and separate from graph construction under the [rights boundary](osm-trial-rights.md).

| Journey, both neutral and Prefer PCN | Within 1 m | Within 2 m | Within 5 m | Field priority |
| --- | ---: | ---: | ---: | --- |
| Hougang to Punggol | 4.01 m | 8.01 m | 40.52 m | Tunnel portals and parallel footpath |
| Hougang to Sengkang | 0 | 0 | 0 | Confirm signed continuation at junctions |
| Sengkang to Punggol | 4.01 m | 8.01 m | 40.52 m | Same two sites as Hougang to Punggol |
| Punggol coast | 0 | 0 | 0 | Check both alignments where the alternatives diverge |
| Entire trial graph | 24.12 m | 52.10 m | 141.26 m | Include Sungei Pinang |

The [replay](connected.py) now also tests complete segments against all in-window [NParks Tracks](../../pipelines/tracks.json) park connector records with ALLOW_CYCLING=N. It finds exactly the original 23 way–record pairs within 5 m. Seven pairs cross in plan view. None shares a positive length of identical centreline. A zero shared length can still hide the same physical path mapped with an offset.

The [pair list](connected.txt) reports minimum separation and the acute or right angle between closest constituent segments (smallest angle on ties). These local angles need not describe the entire record. The table measures graph lengths inside the union of round buffers (64 segments per quadrant) per edge, counting overlapping records once. This replaces the midpoint approximation for this review, explaining the change from 38.6 m and 144.9 m. The radii show sensitivity to offsets. They carry no positional accuracy guarantee.

### Sites on both affected journeys

- **OSM 1585610958 and Tracks 4898–4901.** Two pedestrian overhead bridge records (4899 and 4901) cross at about 87°. The other two stop 4.13 and 4.50 m away at closest approach. The OSM tunnel on layer −1 suggests different levels. Check through access at both portals, ramps, dismount signs and closures. Do not infer a transfer to the bridge.
- **OSM 164418315 and Tracks 4705.** The footpath runs almost parallel (0.1°, minimum gap 3.18 m). About 20.49 m of the way lies within 5 m, including the buffer around the ends. Check which side carries cycling signs and whether a physical divider or common entrance explains the offset.

### Sungei Pinang outside the four journeys

Tracks 4330 is labelled Cycle Track but reports N. It crosses OSM 304604033 at 19.7° and 1585756063 at 87.5°. Check for a short shared approach and signs at the turn. Footpaths 4471–4472 and 4606–4613 approach 1585756063, with crossings at 4609, 4611 and 4613. Inspect junction priority and dismount markings. Service tracks 4952–4953 approach the same way at 8.1° and ways 718039216 and 1465221103 almost perpendicularly. Check gates and where service access ends.

All six ways carry bicycle=designated and foot=designated in the pinned PBF. To repeat this tag check after verifying its SHA256 against [the manifest](../../pipelines/osm.json), run

```sh
uv run --offline --with osmium==4.4.0 python - "$PBF" <<'PY'
import osmium as o
import sys
ids = [164418315, 1585610958, 1585756063, 304604033, 718039216, 1465221103]
for way in o.FileProcessor(sys.argv[1], o.osm.WAY).with_filter(o.filter.IdFilter(ids)):
    print(way.id, dict(way.tags))
PY
```

For every journey, record dated observations in both directions, including closures and restrictions beyond mapped Tracks coverage. Zero nearby flags give no assurance about unrecorded restrictions. No field observations were available. No access changes follow from this review.

## Reproduce

Build the graph with the [pipeline instructions](../../pipelines/README.md). Use the pinned Tracks and URA inputs from the corresponding manifests. From the repository root run

```sh
uv run docs/research/connected.py "$APCN_GRAPH_DIRECTORY/$ALWAYSPCN_PUBLIC_GRAPH.json" "$TRACKS_FILE" "$URA_CONNECTORS_FILE" "$URA_CYCLING_FILE"
cd web
bun test routing/connected.test.ts
uv run mapping/trial.py
```

The last check needs the read-only overlay connection and Playwright Chromium. Repeat the review on refresh. The versioned graph download must remain accessible for all active results. No physical devices or field journeys were verified.
