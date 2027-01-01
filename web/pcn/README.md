# Singapore map layers

Start the [web app](../../README.md#run-locally) and open [Kallang](http://127.0.0.1:3000/#map=1.32154,103.867642,15). Select a line to inspect its source. **Segment link** stores the view, release and feature ID in the URL fragment. A release change invalidates the feature selection while preserving the view.

Use **Layers** to choose a preset or expand a category and select individual groups. **Appearance** controls opacity and label order. Classic OSM uses raster tiles with labels already drawn. The order control is unavailable there. **Data sources** shows individual credits, dates, checks, licences and the OSM road download. The [community groups](../../docs/network-operations.md#community-map) require an authorized local import.

Map visibility, government planning status and community reports do not establish whether a path can be used. [Directions](../routing/README.md) checks the independent routing graph. An unknown access value stays unknown.

## Layer overlap

All ten path groups tested in the [29 December 2026 starter](../../data/README.md) contain sections more than 15 m from the other Everyday paths. **Everyday** keeps the complete URA existing cycling layer. **Everyday** and **Connectors** include **OSM connectors**. These OpenStreetMap paths overlap with connector loops and park tracks but also cover gaps. Toggle them in **Layers → Connectors & paths** to compare the display. Route calculations use the independent routing graph.

Each row compares one group with all the other Everyday path groups at full detail. Streets, plans, closures and diversions are excluded. **Shared** counts distinct vertices with exactly matching coordinates in another group. The percentages count distinct vertices within the stated distance of any other path line, including between its vertices. The last column measures the length of the original lines outside the combined 15 m buffers.

| Group | Distinct vertices | Shared | Within 5 m | Within 15 m | Outside 15 m (km) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Park connectors | 55,338 | 13,808 | 93.5% | 98.0% | 9.93 |
| Connector loops | 30,784 | 19,099 | 95.4% | 99.4% | 3.60 |
| Reviewed PCN · existing | 430 | 13 | 99.5% | 99.5% | 0.04 |
| Park tracks | 234,168 | 7,303 | 29.2% | 42.8% | 359.89 |
| LTA cycling paths | 29,064 | 266 | 86.8% | 94.8% | 29.19 |
| URA existing cycling | 38,100 | 309 | 82.3% | 93.9% | 20.45 |
| OSM cycleways | 28,972 | 323 | 68.7% | 81.5% | 92.76 |
| Round Island Route | 14,269 | 47 | 41.4% | 58.3% | 62.64 |
| Rail Corridor | 603 | 1 | 77.1% | 84.2% | 4.10 |
| OSM connectors | 18,543 | 324 | 77.4% | 89.8% | 46.21 |

For example, 13,726 OSM connector vertices are within 15 m of connector loops and 10,383 are within 15 m of park tracks. The sets intersect. Across all comparison groups, 16,653 of 18,543 vertices qualify, but only 1,487 of 1,895 OSM features stay within 15 m along their entire length. Nearby paths can run in parallel or cross at different levels.

Run the [coverage check](../../pipelines/check_coverage.py) from the project root to repeat the comparison. It projects the indexed geometry to Singapore SVY21 metres and reports counts for each pair of groups as well as their union. The empty group ID denotes NParks park connectors. Without `--directory`, the layer check uses the local release in `.temp/network` including any imported guide paths, or the starter if there is no local manifest.

```sh
uv run --python 3.12 pipelines/check_coverage.py --layers --directory data/singapore
```

## Data contract

The plugin reads [published Singapore indexes](../../docs/network-operations.md) through its dataset reader. The default server needs no database service. Versions, freshness and attribution come from the same release as the features.

| GET request | Response |
| --- | --- |
| `/api/pcn?bbox=103.867,1.321,103.868,1.322` | GeoJSON FeatureCollection with `pcn.v1` metadata, available sources, missing inputs and per-source freshness. Bounds are west, south, east, north. |
| `/api/pcn?catalog=places` | Compressed JSON rows of name, kind, longitude, latitude, postal code, address and semicolon-separated aliases. Postal codes are strings to keep leading zeroes. Missing text fields are empty strings. Older releases have just the first four fields. |
| `/api/pcn?download=roads` | Gzipped SQLite index of the current OSM display data. |

For a viewport request, `groups` is a URL-encoded JSON array of group IDs. Omitting it requests all groups. An empty array returns metadata without geometries so local search can still work with paths hidden. `compress=gzip` requests a compressed response. Broad views suppress detailed streets and park tracks. Invalid bounds and group filters return 400.

The browser checks again after movement, style changes and at one-minute intervals. A stale source shows a warning. Expired layers are hidden. If one index fails, the others can still display. An unreadable manifest or completely unavailable publication returns 503.

## Checks

From `web/` run `bun test pcn` and `uv run mapping/browser.py`. These exercise packaged data and controlled browser fixtures, including sharing, layer state, expiry and credits. See [source and licence details](../../data/README.md) and the [visibility and refresh guide](../../docs/network-operations.md#monitoring-and-recovery).
