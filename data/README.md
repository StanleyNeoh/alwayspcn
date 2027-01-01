# Singapore starter data

[Release manifest](singapore/current.json) · [Refresh and reproduce](../docs/network-operations.md)

The starter contains five government datasets and two OpenStreetMap extracts accessed on **29 December 2026**. The street and place databases expire on **22 January 2027 UTC**. The routing graph expires on **25 January 2027 UTC**. Each gzip filename is the SHA-256 digest of its compressed data. The manifest identifies each database and records its source dates, checksum, processing version, feature counts and licence.

## Government layers

Contains information from the datasets below, accessed from data.gov.sg on 29 December 2026 and made available under the [Singapore Open Data Licence version 1.0](https://data.gov.sg/open-data-licence).

| Publisher | Dataset | Indexed geometry |
| --- | --- | --- |
| National Parks Board | [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view) | 2,765 connector and 12,660 park tracks |
| National Parks Board | [Park Connector Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view) | 878 lines, including five with separate section reviews |
| Land Transport Authority | [Cycling Path Network](https://data.gov.sg/datasets/d_8f468b25193f64be8a16fa7d8f60f553/view) | 8,523 symbolic lines |
| Urban Redevelopment Authority | [Master Plan 2025 Park Connector Line](https://data.gov.sg/datasets/d_cebde179d5cd6b85be36d618c8fe3b85/view) | 1,491 alignments across PCN, Round Island Route and Rail Corridor |
| Urban Redevelopment Authority | [Master Plan 2025 Cycling Network](https://data.gov.sg/datasets/d_8fd4e04e7058ee19521d123caf28a855/view) | 736 existing, 3,821 planned and one conflicting alignment |

Each overlay is a separate compressed SQLite database with a viewport index. Exact duplicate planning lines are grouped with their original source IDs. Simplified lines are available for wide views. Local reviews are separate annotations. These sources provide map context only.

## OpenStreetMap

Street data, places and routing © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The three derived databases are made available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [OSM France country extract](https://download.openstreetmap.fr/extracts/asia/) used for streets and places is dated 23 December 2026. The [BBBike Singapore extract](https://download.bbbike.org/osm/bbbike/Singapore/) is dated 26 December 2026. These products use OSM data only.

- `sources.osm.file` identifies the road and path SQLite database. It includes 113,437 road and street features, 4,564 cycleways and 1,895 connector ways. Display and search use the country [boundary relation](https://www.openstreetmap.org/relation/536780).
- `sources.osm.places` identifies the local JSON catalogue of 116,451 places, roads and addresses covering 70,359 distinct six-digit postal codes. [Place extraction](../pipelines/network/places.py) uses named features, address tags and alternative names in the country extract. Address coverage is incomplete.
- `sources.routing.graph.file` identifies the routing JSON envelope. It includes 601,612 vertices and 681,574 links with direction, mode, dismount, PCN evidence and path categories. It also includes 67,084 way names for directions and local map labels. The graph version hashes its uncompressed payload.

All three files are available in this directory. For a running release the equivalent downloads are `/api/pcn?download=roads`, `/api/pcn?catalog=places` and `/api/graph?version=<graph digest>` on the application origin. The [extraction code](../pipelines/network/streets.py) and [routing builder](../pipelines/national.py) describe the transformations.

## Other material

The community guide and its derivatives are excluded from this directory. Review authorization before adding [guide content](../docs/network-operations.md#community-map) to any environment. The [planning map](../web/mapping/styles.ts) uses tiles from [OpenFreeMap](https://openfreemap.org/) or [OpenStreetMap](https://www.openstreetmap.org/copyright). The [live navigation map](../web/mapping/tracking.ts) uses the routing graph. Provider credits appear on the map. The starter includes no tile cache. Coverage can be incomplete or out of date. Check posted signs and current access before travel.
