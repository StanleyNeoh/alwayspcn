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

Open [localhost on port 3000](http://127.0.0.1:3000/). A reverse proxy must preserve the trailing slash, for example `/proxy/3000/`. The server listens on loopback. Restart it after code or configuration changes.

The [starter data](data/README.md) includes NParks, LTA, URA and OpenStreetMap layers, 5,799 searchable places and a walking and cycling graph. Guest planning works without a database or account. The starter street map and place index expire on **22 January 2027 UTC** and the routing graph on **25 January 2027 UTC**. Refresh before those dates or on first use after them. The server picks up the next validated release while running.

```sh
# From web/ with uv installed
bun run refresh
```

The [operations guide](docs/network-operations.md) covers the daily [cron entry](ops/network.cron), local community map import, coverage checks and rollback. The checked-in release contains the public datasets only. A separate local import uses an authorized export of [PCN and Cycling Paths Singapore](https://pcncyclingsingapore.wordpress.com/).

## Plan a trip

- Search locally for a landmark, station or road, enter `latitude, longitude` or tap the map. Choose cycling or walking. Routes calculate on the device by default.
- Open **Route settings** for one multiplier per road or path type. A 1 km segment at 2.50× costs as much as 2.5 km at 1.00× when ranking routes. Displayed distance and time use the actual path.
- Use **Layers** to inspect the sources. Displaying a line cannot make it routable. Access, closures and diversions can change. Check local signs. This is a planning prototype without national turn-by-turn guidance.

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

### Other configurations

The default is `ALWAYSPCN_PUBLIC_AREA=singapore` and `ALWAYSPCN_PUBLIC_GRAPH=current`. Keep secrets out of public build variables. Use `ALWAYSPCN_PUBLIC_AREA=trial` for the original research interface. Explicit pinned graph or database configurations retain their trial behavior.

- [PostGIS and Airflow pipelines](pipelines/README.md), [Compose test stack](ops/test/README.md) and [Docker migration handoff](docs/local-docker-handoff.md)
- [Reviewed routing experiments](web/routing/README.md) and [published connector trials](web/pcn/README.md)
- [Account setup](web/accounts.md), [Weather](web/weather/README.md) and [release checks](docs/research/release.md)

Routing, street and place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Government overlays contain data from [data.gov.sg](https://data.gov.sg/) made available under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence).
