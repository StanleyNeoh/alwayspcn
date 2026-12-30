# Where PCN enrichment breaks down

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

**Use Tracks for inspection. Withhold automatic routing enrichment.** Only 2,497 of 4,759 connector parts fit exactly one candidate way at 5 m. Even that group includes 17 cycling permissions beside mapped steps. This experiment tests geometric compatibility and mapped adjacency. It cannot establish ground truth, current closures or complete route legality.

## What matched

Split the [2,765 NParks connector features](catalogue.md) at MultiLineString part boundaries. Count each part once, regardless of length. Project both inputs to SVY21 / Singapore TM (EPSG:3414). Keep OSM ways tagged highway path, footway, cycleway, pedestrian or steps, including restricted ways for conflict detection. A candidate's round buffer must cover the entire part. Short fragments may fit perpendicular paths and long parts spanning multiple ways may fail.

| Radius | Unique candidate | Unmatched | Multiple candidates |
|---|---:|---:|---:|
| 3 m | 2,154 | 2,115 | 490 |
| 5 m | 2,497 | 1,208 | 1,054 |
| 10 m | 2,185 | 438 | 2,136 |

5 m maximized unique candidates among these trials. At 10 m ambiguity more than doubled. These are screening thresholds. Before transferring attributes, verify direction of alignment, continuous chains of ways, grade, competing parallels and endpoints against independent references. Carry unresolved attributes as unknown.

## Local Correction C03-1

NParks Ulu Pandan North Bank OBJECTID 14896, CRC BB0A116980298FF0, part 0 (zero-based), is a 4.509 m footpath marked ALLOW_CYCLING=Y. Its sole 5 m candidate [way 364484778](https://www.openstreetmap.org/way/364484778) joins nodes 3684935234 and 3685269658 as [steps](https://wiki.openstreetmap.org/wiki/Tag:highway%3Dsteps). The short line and conflicting evidence cannot support transferring cycling permission. On 16 December 2026 the coordinator independently checked the source records, geometry and coverage and approved suppression for research. No site visit.

[Versioned correction](corrections.json) removes only this pair from the candidate set (2,497 → 2,496). Both originals remain unchanged. The other 16 step conflicts still require review. None of the remaining candidates is automatically approved. Replay against each refresh, reassess if the source changes and retire after resolution. Changed keys, step tags, node lists or lost unique matches trigger review instead of applying this correction.

## Mapped path samples

Use OSM node identity for adjacency and inspect [relative layers](https://wiki.openstreetmap.org/wiki/Key:layer), entrances and explicit transitions. These hand-picked two-way sequences show local topology only. Arrows indicate inspection order.

| Segment | OSM ways | Shared node | Evidence |
|---|---|---:|---|
| Siglap bridge | 41425649 → 160608025 | 506678914 | Transition onto layer 1 bridge. Both designate walking and cycling. |
| Dairy Farm crossing | 43444614 → 1534268077 | 7574592030 | Both designate walking and cycling. Node tagged highway=crossing. Check signals and restrictions separately. |
| Bedok underpass | 46821374 → 180910354 | 993732802 | Transition into tunnel on layer −1. Both designate walking and cycling. |
| Siglap shelter | 41524377 → 896406907 | 7540298607 | Only the second reports covered=yes. Footway cycling access unresolved. |

### Withheld connections

- Siglap [covered bridge](https://www.openstreetmap.org/way/41843054) × [sidewalk](https://www.openstreetmap.org/way/896403303) has zero planar separation and no shared node. Bridge layer 1, sidewalk layer unspecified. No transfer.
- Alexandra [connector](https://www.openstreetmap.org/way/161136214) - - - [footway](https://www.openstreetmap.org/way/546406719) has a 13.565 m minimum separation. No node on that footway occurs on any other selected way. This is an isolated component in this subset. Other highway types may provide access. Show only a dashed inspection line, excluded from routing and navigation pending independent evidence.

For routing, use OSM geometry, directional restrictions and barriers. Confirm every movement, including shared nodes, against mode and access rules. Use NParks for connector identity and mode flags on confirmed correspondences. Block explicit prohibitions and withhold conflicting or missing permission pending review. Apply verified closures first. Use explicit coverage tags only on their own spans. Planning alignments and loop names supply context only. This probe does not evaluate turn restrictions or construct routes.

## Reproduction

Downloaded 16 December 2026 UTC. Use a temporary directory for data. Run from docs/research with Python 3.12. Live files rotate and may require a data.gov.sg key as described in the [catalogue](catalogue.md). Check hashes before comparing results. Use the original snapshots for exact reproduction.

```sh
d=$(mktemp -d)
curl -fsSL https://download.bbbike.org/osm/bbbike/Singapore/Singapore.osm.pbf -o "$d/Singapore.osm.pbf"
url=$(curl -fsS https://api-open.data.gov.sg/v1/public/api/datasets/d_306cc1018cb733346681883ee6d73054/poll-download | jq -er .data.url)
curl -fsSL "$url" -o "$d/tracks.geojson"
sha256sum "$d/Singapore.osm.pbf" "$d/tracks.geojson"
uv run --python 3.12 --with osmium==4.4.0 --with shapely==2.2.0 --with pyproj==3.8.0 \
  connectivity.py "$d/Singapore.osm.pbf" "$d/tracks.geojson" > "$d/report"
sh check-connectivity.sh "$d/report"
```

The [report](connectivity.py) prints conflicts, radius / unique / unmatched / ambiguous counts, correction disposition, then pairs with shared nodes, crossing nodes, distance in metres, whether the second way is isolated and selected tags.

- [BBBike Singapore regional extract](https://download.bbbike.org/osm/bbbike/Singapore/) © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright), SHA256 `f786a63899e8a2edc3159c8bd452e688d490e92c2c7dae4781e2d291437d8cd5`.
- Contains information from [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view) accessed on 16 December 2026 under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence), SHA256 `2df9d9170d716ceefc2e82aa8889a21a27a3a086996bf330a6ab6b21cb1f0627`. Review combined database distribution obligations before publication.
