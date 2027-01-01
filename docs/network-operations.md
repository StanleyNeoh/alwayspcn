# Singapore network operations

The [data pipeline](../pipelines/README.md) publishes the map, search catalogue and routing graph to one directory. Use a single scheduler per directory. Each invocation runs once.

## Run a refresh

Use a Linux or macOS host with [uv](https://docs.astral.sh/uv/) and access to data.gov.sg, OSM France and the BBBike extract service. Run from the repository root as the user that serves the app.

```sh
uv run --python 3.12 pipelines/sync.py
```

This fetches five government datasets and two OpenStreetMap extracts. The country extract from OSM France supplies streets and search, including the western and eastern fringes of Singapore. The independent BBBike extract supplies the walking and cycling graph. No API key or database is required. The first run builds the indexes, place catalogue and graph. Later runs check remote metadata and file identity before downloading changed content. `--force` repeats the transfers. The refresh is isolated by an exclusive lock and exits nonzero on a source error.

The web server uses `.temp/network/current.json` when present and otherwise loads [the starter](../data/README.md). To keep data outside the checkout, use `--directory /absolute/path` on each refresh and set `APCN_NETWORK_DIR` to the same absolute directory on the server after a successful first run. An explicitly configured path takes precedence and fails closed when broken. Keep the raw and publication directories out of static file serving. Generated files are private to the writing user by default.

A valid `singapore.v1` release has five government indexes plus separate `osm` street and place data and a `routing` graph. The optional `guide` index is private. A first refresh must produce all seven public inputs before it can take over from the starter.

If an existing volume has the older four-field place catalogue, run the regular refresh after deploying the updated clients. The changed street processor rebuilds the catalogue even when the extract is unchanged. Check `sources.osm.placeCount` and `sources.osm.postcodeCount` in `current.json`. Before the refresh finishes, the updated clients can still search the names in an older catalogue.

For live navigation on an existing volume, the regular refresh also rebuilds the routing graph with street names. Check for `sources.routing.processor` set to `national-guidance-v4` in `current.json`. A valid older graph supports unnamed directions until the refresh completes. An active navigation session keeps its original graph. Plan a new trip to pick up a replacement.

API requests read the active manifest and switch to new content without a process restart. Open maps check for changes on movement and once a minute. A new route request revalidates the graph. Recalculate an existing route to use new data. An explicit graph download can still retrieve a retained, unexpired version by its digest. New calculations always use the active release.

## Daily checks

[ops/network.cron](../ops/network.cron) is a user crontab entry for a UTC host. The sample runs daily at 19:15 UTC, which is 03:15 in Singapore. Set the real checkout and absolute `uv` paths, test the command under the service account, then add the line to that account’s existing crontab. On a host set to Singapore time use `15 3 * * *`. Retain the other entries. No schedule is installed by starting the application.

For [Coolify](coolify.md#keep-the-map-current), schedule `python /app/pipelines/sync.py` inside the `web` service. Its mounted volume keeps releases across deployments. Configure cron mail or the job monitor to capture errors and alert when the last successful check is overdue.

## Community map

The [PCN and Cycling Paths Singapore guide](https://pcncyclingsingapore.wordpress.com/) is a separate source. Its KML and derived database stay outside the public bundle. Import only an export you are allowed to use in the target environment. Keep the original file timestamp.

```sh
uv run --python 3.12 pipelines/sync.py --guide /path/to/authorized.kml
uv run --python 3.12 pipelines/check_coverage.py --require-indexed
```

The importer validates the document name, folders, styles, bounds and line counts. **Layers → Community** includes the full set of supported lines, including mountain bike trails, works, closure reports, diversions and future projects. Point markers, images and HTML are outside this comparison. The guide is a display layer only.

Supply a newly authorized export to update this source. A daily job may pass `--guide` for a file kept current by an authorized upstream process. The public-source job alone retains a prior guide without advancing its date. Touching or recopying an identical active export cannot renew it. To remove it from the active map run `uv run --python 3.12 pipelines/sync.py --remove-guide`. Retained history and raw files remain private.

To quantify coverage of the seven public inputs independently, run

```sh
uv run --python 3.12 pipelines/check_coverage.py --directory data/singapore --guide /path/to/authorized.kml
```

`--require-indexed` requires a line-for-line match against the imported guide, including its source digest. The proximity report separately samples the guide’s PCN and cycling lines at 10 m intervals in Singapore’s SVY21 projection and measures distance to NParks, LTA and OSM connector or cycleway lines. A nearby parallel path or crossing can match. Neither proximity nor a matching geometry establishes travel access.

To [compare the displayed path layers](../web/pcn/README.md#layer-overlap) after a refresh, run `uv run --python 3.12 pipelines/check_coverage.py --layers`. This reads the published indexes and works without a guide export.

## Monitoring and recovery

Inspect `.temp/network/refresh-status.json` and the refresh exit code. The report records UTC run time, per-source states, errors and the active digest. Keep logs private. Files are written beside the target then renamed atomically. A new directory must contain all seven public inputs before activation. Later runs can advance independently successful sources and retain the last good version of a failing source. A malformed file, unexpected schema, regressed timestamp or large drop in coverage triggers review.

| Source | Warning | Hidden or rejected |
| --- | --- | --- |
| NParks, LTA, URA | 30 days since last successful check | 90 days since check |
| OSM map and graph, checked separately | 14 days since check | 30 days since check or the extract’s 30-day expiry, whichever comes first |
| Local guide | 7 days from file date | 30 days from file date |

A successful source check says when the provider was checked. A dataset can still describe older records. Check the provider’s date and field conditions. Expiry of the country extract hides its streets and catalogue. Routing expiry disables calculations. Independently valid sources remain available.

To roll back, choose a previously retained manifest from `.temp/network/releases/`. Use its full 64-character digest without the extension.

```sh
uv run --python 3.12 pipelines/sync.py --rollback "$RELEASE_DIGEST"
```

Rollback verifies the referenced files and restores their recorded dates. Expiry still applies. A later refresh can advance the release again. Keep sufficient disk space for `raw/`, the active files and any history needed for rollback. The job does not prune historical data.

## Make a public starter

Check the source dates and [credits](../data/README.md) first. To create a new directory containing only the five government indexes, OSM street database, OSM places and OSM graph, run

```sh
uv run --python 3.12 pipelines/bundle.py .temp/network .temp/starter-candidate
```

The exporter verifies the active manifest, known source URLs, licences and file digests. It excludes the guide, raw files and historical releases. The target must be new. Test with `APCN_NETWORK_DIR` pointing at the candidate before replacing the packaged data as a unit and updating the dates and counts in the documentation.

## Routing boundary

The graph is built from OSM alone. The low six flag bits store direction, travel mode, connector evidence and dismount. Higher bits index `compact.pathTypes`. While cycling, a dismount uses the footpath rate. Otherwise explicit connector evidence wins over base road class. Other modes use the same classes on their own eligible links. The route cost is the sum of each traversed length times its rate, including partial links at pins. Filtering a map layer cannot alter route access.

Connector tagging and bicycle relations are incomplete. Direction, access, excluded turns, disconnected patches and a 250 m matching limit can exclude trips. A pin can match across a barrier and the distance from pin to matched point is outside the itinerary. Check the offsets under **Route details**. The planner has no live closure feed.
