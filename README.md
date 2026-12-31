# AlwaysPCN

Plan a walk or ride in Singapore. Choose **Plan route**, fill **From** and **To** by search or map tap, then compare time, distance and the share of each route on park connectors.

[Phone view](docs/upgrade/route-mobile.png) · [Using the planner](docs/product-guide.md) · [Audit and requirements](docs/upgrade-audit.md) · [Data and refresh](docs/network-operations.md)

![Cycling from Gardens by the Bay to East Coast Park with two route choices](docs/upgrade/route-desktop.png)

## Run locally

Use Bun 1.4.5 and a WebGL 2 browser. Map tiles use the internet. From the project root, run

```sh
cd web
bun install --frozen-lockfile
bun run dev
```

Open [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Bun listens on loopback by default. Set `APCN_HOST` to change the listen address and `PORT` to change the port. Restart Bun after code or configuration changes. The app serves the map, assets, workers and `/api/*` at the root of a single origin.

The [starter data](data/README.md) includes NParks, LTA, URA and OpenStreetMap layers, 5,799 searchable places and a walking and cycling graph. Guest planning works without a database or account. The starter street map and place index expire on **22 January 2027 UTC** and the routing graph on **25 January 2027 UTC**. Refresh before those dates or on first use after them. The server picks up the next validated release while running.

```sh
# From web/ with uv installed
bun run refresh
```

The [operations guide](docs/network-operations.md) covers the daily [cron entry](ops/network.cron), local community map import, coverage checks and rollback. The checked-in release contains the public datasets only. A separate local import uses an authorized export of [PCN and Cycling Paths Singapore](https://pcncyclingsingapore.wordpress.com/).

## Plan a trip

- Search locally for a landmark, station or road, enter `latitude, longitude` or tap the map. Choose cycling or walking. Routes calculate on the device by default.
- Open **Route settings** for one multiplier per road or path type. A 1 km segment at 2.50× costs as much as 2.5 km at 1.00× when ranking routes. Displayed distance and time use the actual path.
- Use **Layers** to inspect the sources. Displaying a line cannot make it routable. Access, closures and diversions can change. Check local signs. Use the planner to compare routes before setting off. It has no turn-by-turn guidance.

## Development

Mapping and routing are [separate plugins](docs/adr/0009-implement-mapping-and-routing-as-plugins.md). The web client uses Bun, TypeScript and MapLibre. The [Expo clients](native/README.md) share the route solver, search and penalty settings format on Android and iOS. Physical-device testing is still needed.

```sh
# From web/
bunx tsc
bun test
uvx --from playwright==1.66.0 playwright install chromium --only-shell
uv run mapping/browser.py
uv run routing/browser.py
```

See [verification and open checks](docs/upgrade-verification.md), [data credits](data/README.md) and the [glossary](GLOSSARY.md).

## Configuration and operations

The web and mobile clients use one Singapore planner. A fresh checkout needs no environment file. For a remote installation, put an HTTPS endpoint in front of the web server and forward the whole origin, including WebSocket upgrades at `/api/plugins`. Serve each app on its own host. A URL with a path prefix is unsupported.

| Task | Start here |
| --- | --- |
| Deploy the web app with a separate PostgreSQL database | [Coolify with Docker Compose](docs/coolify.md) |
| Change the data directory, schedule refreshes or roll back | [Network operations](docs/network-operations.md) |
| Understand map data and routing | [Map layers](web/pcn/README.md) and [routing contract](web/routing/README.md) |
| Run on Android or iOS | [Native setup](native/README.md) |
| Enable Google sign-in and workspace sync | [Accounts](web/accounts.md) and [rainfall](web/weather/README.md) |
| Reproduce the separate dataset and assessment pipeline | [PostGIS and Airflow](pipelines/README.md), [Compose test stack](ops/test/README.md) and [admin console](web/admin/README.md) |

See the [project documentation](docs/README.md) for the supported interfaces and historical studies. [Greenfield development](docs/adr/0003-greenfield-breaking-changes.md) permits breaking changes. Use matching server and client builds and start with current data.

Routing, street and place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Government overlays contain data from [data.gov.sg](https://data.gov.sg/) made available under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence).
