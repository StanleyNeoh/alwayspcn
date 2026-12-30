# Singapore map layers

Start the [web app](../../README.md#run-locally) and open [Kallang](http://127.0.0.1:3000/#map=1.32154,103.867642,15). Select a line to inspect its source. **Segment link** stores the view, release and feature ID in the URL fragment. A release change invalidates the feature selection while preserving the view.

Use **Layers** to choose a preset or expand a category and select individual groups. **Appearance** controls opacity and label order. Classic OSM uses raster tiles with labels already drawn. The order control is unavailable there. **Data sources** shows individual credits, dates, checks, licences and the OSM road download. The [community groups](../../docs/network-operations.md#community-map) require an authorized local import.

Map visibility, government planning status and community reports do not establish whether a path can be used. [Directions](../routing/README.md) checks the independent routing graph. An unknown access value stays unknown.

## Data contract

The plugin reads [published Singapore indexes](../../docs/network-operations.md) through its dataset reader. The default server needs no database service. Versions, freshness and attribution come from the same release as the features.

| GET request | Response |
| --- | --- |
| `/api/pcn?bbox=103.867,1.321,103.868,1.322` | GeoJSON FeatureCollection with `pcn.v1` metadata, available sources, missing inputs and per-source freshness. Bounds are west, south, east, north. |
| `/api/pcn?catalog=places` | Compressed JSON rows with name, kind, longitude and latitude for local search. |
| `/api/pcn?download=roads` | Gzipped SQLite index of the current OSM display data. |

For a viewport request, `groups` is a URL-encoded JSON array of group IDs. Omitting it requests all groups. An empty array returns metadata without geometries so local search can still work with paths hidden. `compress=gzip` requests a compressed response. Broad views suppress detailed streets and park tracks. Invalid bounds and group filters return 400.

The browser checks again after movement, style changes and at one-minute intervals. A stale source shows a warning. Expired layers are hidden. If one index fails, the others can still display. An unreadable manifest or completely unavailable publication returns 503.

## Checks

From `web/` run `bun test pcn` and `uv run mapping/browser.py`. These exercise packaged data and controlled browser fixtures, including sharing, layer state, expiry and credits. See [source and licence details](../../data/README.md) and the [visibility and refresh guide](../../docs/network-operations.md#monitoring-and-recovery).
