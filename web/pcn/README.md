# Inspect a published connector

The [current planner](../../docs/product-guide.md) uses the [portable Singapore release](../../docs/network-operations.md). The instructions below cover the retained research fixtures. Use the trial area or the indicated database configuration for those experiments.

1. Follow [Publish NParks Tracks](../../pipelines/README.md) with the reviewed 16 December 2026 files. Let the DAG test exit. Leave PostGIS running with the active publication. The checksum rejection exercise in that guide leaves the valid publication in place.
2. In `web/`, set `PCN_DATABASE_URL` to a local PostgreSQL connection URI for a read-only role with access to the publication function and underlying tables. Keep the URI on the server. For local Bun restarts you can save `PCN_DATABASE_URL=…` in the ignored `web/.env.local` file. Run `bun install --frozen-lockfile`, then `bun run dev`.
3. Open [Kallang](http://127.0.0.1:3000/#map=1.32154,103.867642,15) or append `#map=1.32154,103.867642,15` to the proxy root ending in a slash. Click the green path at the centre. The selected line turns blue. On the reviewed publication, 15043 is Kallang Park Connector, a Cycle Track with walking and cycling reported as allowed. Check the NParks Tracks link, access date, licence, version and freshness. These are source attributes. Check posted signs before using paths.
4. Open **Segment link** in a new tab. The fragment identifies the map view, publication version and source feature ID. Only a match in the current viewport and publication opens the inspector. Closing the inspector preserves the view.
5. Open **Park connectors**. Hide the paths, set 50% opacity, choose **Above labels**, and show them again. Switch between Light and Dark. Classic OSM has labels baked into raster tiles, so order is unavailable there. The layer remains registered when hidden.
6. Reload while Airflow is stopped. Inspect the same connector. In the network panel, look for a relative GET to `api/pcn?bbox=west,south,east,north`. The request stays within Singapore bounds, and simplification scales with viewport span. Geometry is checked again on settled map movement, style changes and once per minute while enabled and visible. PostGIS decides freshness. Stale paths carry a warning. Expired or unavailable data clears paths and segment details. Missing database configuration or publication returns HTTP 503 and leaves map controls available.

For a reviewed publication append `#map=1.384694,103.878417,16` to the proxy root and select the central line. Expect Punggol Park Connector, the 2010 opening statement and a Project evidence link. Walking and cycling permissions remain unknown. Green indicates Tracks or reviewed existing sections. Blue indicates other Loop segments. Old versioned links retain their map view but require a new selection after publication changes.

For the four-source publication open `#map=1.437632,103.698232,16` and select the orange line. Expect URA PCN with unknown status. Open **Park connectors** and scroll to toggle each category independently. Existing and planned cycling, Round Island Route and Rail Corridor start hidden. A versioned segment link enables its category. The browser receives all categories for the requested viewport, including hidden ones.

In **Park connectors**, use **Status** to switch between Existing, Planned, Unverified, Conflicting and Default. Toggle individual sources for a custom selection. Test Conflicting at `#map=1.336402,103.943704,16`. Selecting the line shows both URA source IDs. [Status limits and overlap measurements](../../docs/research/pcn-status-sources.md) explain why an existing connector may have sections visible only in the default view.

For the four-source view, choose **Existing PCN** for the reviewed sections in Punggol and at Yishun Dam (`#map=1.4236247,103.8604442,17`). Choose **Planned PCN** at `#map=1.3294748,103.863538,17` for the Kallang PIE crossing. These two filters isolate reviewed sections only. Select a line and open **Project evidence** for the official account. Other lines can overlap a reviewed section in the broader views.

## Local database access

Set up a separate login role with your local PostgreSQL authentication method. The reader uses the public schema and the existing function with invoker rights. The role needs no source bytes, writes or access to the Airflow database. These grants were tested with a dedicated login named `apcn_viewer`.

```sql
GRANT USAGE ON SCHEMA public TO apcn_viewer;
GRANT SELECT (version, metadata, published_at) ON pcn_versions TO apcn_viewer;
GRANT SELECT ON pcn_active, pcn_segments TO apcn_viewer;
GRANT EXECUTE ON FUNCTION pcn_paths(float, float, float, float, float) TO apcn_viewer;
```

## Checks from web/

Run `bunx tsc`, `bun test` and `uv run mapping/browser.py` with Playwright Chromium installed. The real Kallang API test requires the configured URI and an eligible publication. If you saved the URI in `.env.local`, run `bun --env-file=.env.local test` to include that test. Plain `bun test` skips it unless the variable is exported. Browser tests use deterministic provider and publication responses, including a stale-to-expired transition and a proxied segment selection.

On 16 December 2026, the local read-only API and Chromium at 320 × 568 showed Kallang Park Connector on publication `1c672d4c1f` with Airflow stopped. This checks the path from the pinned file to the map. The synthetic browser checks exercise expiry independently of that live database.
