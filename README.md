# AlwaysPCN

Plan a walk or ride in Singapore. Choose **Plan route**, fill **From** and **To** by search or map tap, then compare time, distance and the share of each route on park connectors. In a phone or laptop browser, select a route and choose **Start navigation** for [live directions](docs/product-guide.md#navigate-on-the-web).

[Phone view](docs/screenshots/route-mobile.png) · [Live navigation](docs/screenshots/navigation-mobile.png) · [Using the planner](docs/product-guide.md) · [Deployment](docs/coolify.md) · [Data and refresh](docs/network-operations.md)

![Three route suggestions and a colour-coded cycling route from Marina Barrage to West Coast Park](docs/screenshots/route-desktop.png)

## Run locally

Use Bun 1.4.5 and a WebGL 2 browser. Map tiles use the internet. From the project root, run

```sh
cd web
bun install --frozen-lockfile
bun run dev
```

Open [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Bun listens on loopback by default. Set `APCN_HOST` to change the listen address and `PORT` to change the port. Restart Bun after code or configuration changes. The app serves the map, assets, workers and `/api/*` at the root of a single origin.

The [starter data](data/README.md) includes NParks, LTA, URA and OpenStreetMap layers, 116,451 searchable places and addresses covering 70,359 postal codes, and a walking and cycling graph. Guest planning works without a database or account. The starter street map and place index expire on **22 January 2027 UTC** and the routing graph on **25 January 2027 UTC**. Refresh before those dates or on first use after them. The server picks up the next validated release while running.

```sh
# From web/ with uv installed
bun run refresh
```

Each refresh runs once. For daily updates, configure a [Coolify scheduled task](docs/coolify.md#keep-the-map-current) or install the [cron entry](ops/network.cron). The [operations guide](docs/network-operations.md) covers monitoring, coverage checks and rollback. The starter contains public datasets only. The optional community layer uses an authorized local export of [PCN and Cycling Paths Singapore](https://pcncyclingsingapore.wordpress.com/).

## Plan a trip

- Search locally by place, address, postal code or station code, enter `latitude, longitude` or tap the map. Choose cycling or walking. Routes calculate on the device by default.
- Open **Route settings** for one multiplier per road or path type. A 1 km segment at 2.50× costs as much as 2.5 km at 1.00× when ranking routes. Displayed distance and time use the actual path.
- For live directions, use HTTPS or localhost, allow location and keep the tab visible. The web app follows your progress, shows upcoming turns and recalculates on your device if you leave the route.
- Use **Map layers** to inspect the sources. Displaying a line cannot make it routable. Access, closures and diversions can change. Check local signs.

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

See [verification](docs/verification.md), [data credits](data/README.md) and the [glossary](GLOSSARY.md).

## Configuration and operations

The web and mobile clients use one Singapore planner. A fresh checkout needs no environment file. For a remote installation, put an HTTPS endpoint in front of the web server and forward the whole origin, including WebSocket upgrades at `/api/plugins`. Serve each app on its own host. A URL with a path prefix is unsupported.

| Task | Start here |
| --- | --- |
| Deploy the web app with a separate PostgreSQL database | [Coolify guide](docs/coolify.md) and [Compose file](compose.yaml) |
| Change the data directory, schedule refreshes or roll back | [Network operations](docs/network-operations.md) |
| Understand map data and routing | [Map layers](web/pcn/README.md) and [routing contract](web/routing/README.md) |
| Run on Android or iOS | [Native setup](native/README.md) |
| Enable Google sign-in and workspace sync | [Accounts](web/accounts.md) and [rainfall](web/weather/README.md) |
| Build and test the Singapore release | [Data pipeline](pipelines/README.md) and [routing graph](pipelines/national.md) |

The [project documentation](docs/README.md) covers the architecture, APIs and release checks.

Routing, street and place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Government overlays contain data from [data.gov.sg](https://data.gov.sg/) made available under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence).
