# <img src="docs/alwayspcn.svg" width="38" alt=""> AlwaysPCN

Explore Singapore’s Park Connector Network (PCN) and compare walking and cycling routes between two map pins. See how much extra distance a connector-friendly route adds, where you may need to walk your bike and which paths are still planned.

[Product guide](docs/product-guide.md) · [Phone preview](docs/prototype/singapore-mobile.png) · [Coverage and test results](docs/research/singapore.md)

![Walking route from Jurong East towards Marina Bay with two alternatives and PCN coverage](docs/prototype/singapore-desktop.png)

> [!IMPORTANT]
> This is a private planning prototype. Coverage is incomplete, and the planner cannot verify current access or live closures. Turn-by-turn guidance is disabled for the Singapore graph.

## Use the running planner

On the configured VPS, open `/proxy/3002/` under your signed-in code-server address. Keep the trailing slash. On the host itself, open [localhost on port 3002](http://127.0.0.1:3002/).

1. Choose **Plan route**. Tap the map once for **Start** and again for **End**.
2. Choose **Walking** or **Cycling** and select **Calculate route**.
3. Try **Prefer PCN** and calculate again. Compare distance, estimated time and connector coverage. For cycling, **Prefer riding** favours paths where you can stay on the bike.

See the [product guide](docs/product-guide.md) for waypoints, route scores, existing and planned paths, privacy and troubleshooting.

## Run locally

Use Bun 1.4.5, a WebGL 2 browser and internet access for map tiles. Install [uv](https://docs.astral.sh/uv/) for data builds and browser tests. Run the commands from the repository root.

```sh
(cd web && bun install --frozen-lockfile)
```

### Explore the map without a dataset

```sh
(cd web && bun run dev)
```

Open [the guest map](http://127.0.0.1:3000/) or `/proxy/3000/`. This starts the map, styles and place search. Routing and connector overlays each need their own data. Stop the server with Ctrl+C.

### Enable Singapore routing

The prepared graph in `.temp/singapore/` is local to the VPS and excluded from Git. If that directory already contains `version` and its matching JSON file, skip the build.

For a fresh checkout, obtain the reviewed Singapore OSM extract identified in [the source manifest](pipelines/osm.json). Set `OSM_FILE` to its path. The provider updates the download, so a current extract can differ. A changed checksum or expired review requires a [new source review](pipelines/national.md). The December 2026 graph expires on 15 January 2027 UTC.

```sh
export OSM_FILE="/path/to/Singapore.osm.pbf"
mkdir -p .temp/singapore
uv run pipelines/national.py "$OSM_FILE" .temp/singapore > .temp/singapore/next &&
  mv .temp/singapore/next .temp/singapore/version
```

Start the planner using the prepared graph. Use a free port if 3002 is already running.

```sh
(
  set -eu
  export APCN_GRAPH_DIRECTORY="$PWD/.temp/singapore"
  version=$(cat "$APCN_GRAPH_DIRECTORY/version")
  test -s "$APCN_GRAPH_DIRECTORY/$version.json"
  export ALWAYSPCN_PUBLIC_GRAPH="$version"
  export ALWAYSPCN_PUBLIC_AREA=singapore
  cd web
  PORT=3002 bun run dev
)
```

Open [the planner](http://127.0.0.1:3002/) or `/proxy/3002/`. The server binds to loopback and builds the browser bundle on startup. Restart it after source or configuration changes. Keep secrets out of `ALWAYSPCN_PUBLIC_*` variables, which are bundled into the browser.

### Optional services

Moving from the VPS to local Docker? Follow the [migration handoff](docs/local-docker-handoff.md) to restore the reviewed datasets and test the full stack.

For an isolated database and Airflow scheduler, see the [Compose test stack](ops/test/README.md).

| To enable | Setup |
| --- | --- |
| NParks and URA map layers | [Publish the reviewed data](pipelines/README.md), then set a read-only [PCN_DATABASE_URL](web/pcn/README.md) before starting the server. |
| Google sign-in and saved items | [Configure web accounts](web/accounts.md) with a dedicated database. Guest planning works without an account. |
| Rainfall observations | Enable [Weather](web/weather/README.md) from a signed-in workspace. |
| Android and iOS development builds | Follow the [native client guide](native/README.md). Physical-device verification remains open. |

## Development

Mapping and Routing are separate plugins. Mapping owns the map, search and layers. Routing uses the public map interface to pick stops and draw routes. The [architecture decision](docs/adr/0009-implement-mapping-and-routing-as-plugins.md) explains the boundary. The [data pipelines](pipelines/README.md) publish versioned snapshots separately from the web server.

Run the web checks in a fresh shell with the dependencies installed. Browser checks require Playwright Chromium.

```sh
cd web
bunx tsc
bun test
uvx --from playwright==1.66.0 playwright install chromium --only-shell
uv run mapping/browser.py
uv run routing/browser.py
```

Some tests require publications or database fixtures and skip when unavailable. See the [Singapore replay instructions](docs/research/singapore.md#reproduce), [release checks](docs/research/release.md) and [project glossary](GLOSSARY.md).

Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The route result links to the matching graph. See [map providers](docs/prototype/README.md#try-the-guest-map) and [overlay sources](pipelines/README.md) for separate credits and terms.
