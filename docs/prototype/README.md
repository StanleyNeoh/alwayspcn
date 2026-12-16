# West Sengkang to Punggol

[Desktop preview](riverbank-desktop.png) · [Mobile preview](riverbank-mobile.png) · [Junction review and rebuild](../research/sengkang.md#private-riverbank-experiment)

On the code-server host, open `/proxy/3002/` and refresh if an older planner is still open. Choose **Plan route**, select **West Sengkang to Punggol**, press **Use West Sengkang to Punggol example** and **Calculate route**. Both modes give 5,141 m with 70% marked PCN. The trial uses the mapped riverbank path past the closed spur. Cycling access remains unverified. Navigation stays disabled.

Only the [riverbank build](../research/sengkang.md#rebuild) includes this example. The [coverage map](../research/components.md#inspect-the-networks) on `/proxy/3003/` shows the original component audit before this correction.

# Connected northeast trial

[Desktop route](connected-desktop.png) · [Mobile comparison](connected-mobile.png) · [Evidence and limitations](../research/connected.md)

Open `/proxy/3002/` on the code-server host, including the trailing slash. Choose **Plan route**, select **Hougang to Punggol**, use the example and calculate. For two choices select **Punggol coast**, use the example, choose **Prefer PCN**, set **Score tolerance** to **50%** and calculate. Toggle **Highlight PCN** to see OSM-marked portions. The independent NParks and URA overlays can differ.

For a fresh launch, [build the graph](../../pipelines/README.md#connected-northeast-research-build) and keep the exported variables in the same shell. Use the read-only PCN_DATABASE_URL for overlays. From the repository root run

```sh
cd web
bun install --frozen-lockfile
PORT=3002 bun run dev
```

Keep this trial private. Cycling access needs review around Serangoon. The map supports planning only. To run the original section trial, use a shell without ALWAYSPCN_PUBLIC_GRAPH.

# Try the guest map

[Desktop overview](connectors.png) · [Search](search.png) · [Kallang inspection](kallang.png) · [Phone inspection](kallang-phone.png) · [Phone controls](controls-phone.png)

For the connector layer, [publish the reviewed NParks snapshot](../../pipelines/README.md) and [configure a read-only connection](../../web/pcn/README.md). PostGIS serves the published version independently of Airflow. Without a database, the map and search still work and the layer reports that it is unavailable.

Run from the repository root with Bun 1.4.5. Open [the local workspace](http://127.0.0.1:3000/) in a WebGL 2 browser. Restart after editing the source.

```sh
cd web
bun install --frozen-lockfile
bun run dev
```

With code-server on the same VPS, open `/proxy/3000/` under your signed-in code-server URL. Keep the trailing slash so the browser resolves scripts, styles and the map worker inside the proxy. The Bun server can stay on loopback.

This [local trial](../research/gate.md) uses MapLibre GL JS. Light and Dark are custom styles using [OpenFreeMap](https://openfreemap.org/) vector tiles, © [OpenMapTiles](https://openmaptiles.org/), data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Classic OSM uses [standard raster tiles](https://operations.osmfoundation.org/policies/tiles/). Each provider receives requests for the area you view. Availability varies. Use the public services for manual review only.

Use **Map style** in the top right to choose **Light**, **Dark** or **Classic OSM**. The map keeps your location marker, zoom and orientation when switching. A fresh page opens in Light. Zoom in for street names and paths. Neither simplified style shows every map feature.

## Review tickets 07–09

1. Open **Search places** and type **Kallang**. Select **Kallang Riverside Park** from the 16 approximate local landmarks. Try the place link. Browser Back or Escape closes the inspector and restores the earlier view.
2. To try a wider search, enter a public landmark such as **Gardens by the Bay** and press **Search Photon**. Only this explicit action sends the text to the public Photon demo. Avoid private addresses and precise coordinates. Filter by source to compare the groups.
3. In a fresh tab, go to `/proxy/3000/#map=1.32154,103.867642,15` on the code-server host. Click the green path in the centre. The selected Kallang Park Connector segment turns blue. Check its reported access, source, licence, version and date. Try the segment link. These are indicative paths, with no verification of connectivity or live closures.
4. Close the inspector and select **Park connectors**. Adjust opacity, move the paths above or below labels and toggle visibility. Switch map styles. Classic OSM embeds labels in the image, so label order is only adjustable on Light and Dark.
5. At phone width, try collapsing, expanding and restoring the sheet. Check that the map credits remain readable.

These previews use the live PostGIS publication and Chromium through an authenticated code-server proxy with Airflow stopped. The phone previews use 390 × 844 and 320 × 568 viewports. Physical devices remain untested.

![Selected Kallang Park Connector with publication details](kallang.png)

![Kallang inspection on a phone](kallang-phone.png)
![Layer visibility, opacity and order on a narrow phone](controls-phone.png)

## Earlier guest map review

[Desktop](desktop.png) · [Phone](phone.png) · [Dark style](dark.png)

## Repeatable checks

From `web/`, with Bun dependencies installed, use uv and Python 3.11 or newer. On Linux add `--with-deps` to the browser installation command if system libraries are missing.

```sh
bunx tsc
bun test
uvx --from playwright==1.66.0 playwright install chromium --only-shell
uv run mapping/browser.py
```

For the live Kallang HTTP test, export `PCN_DATABASE_URL` or use `bun --env-file=.env.local test` if you saved the local connection there. Otherwise Bun skips that check. The browser suite runs an isolated server on a random loopback port. It intercepts tile requests with synthetic images and exercises location with simulated permissions. It requires no account, routing graph, API or Airflow. The [replacement test](../../web/mapping/browser.py) registers a notebook through [the same interface](../../web/shell.ts) as [the guest entry point](../../web/guest.ts), checks permission scope and closes the workspace.


## Standards

Review of tickets 07–09 found one missing lifecycle check and two maintenance risks. A failing dataset contribution could stop the workspace from opening. The shell now isolates activation failures. Map and segment links now share a viewport format, and expiry enforcement uses the freshness value directly so changing a label cannot expose expired geometry.

## Spec

Review found four gaps. The publisher now rejects invalid freshness thresholds before activation. Switching from place inspection to another panel preserves the current camera. The visible layer credits include the source, access date and licence link. The phone sheet now supports collapse, restore and expansion.

All three standards findings and four spec findings were addressed. The main risks were a blocked map at startup and an unreadable active publication. Local verification on 16 December 2026 passed TypeScript, 24 Chromium cases, two HTTP tests and five PostGIS tests. A separate authenticated proxy check reopened Kallang segment 15043 with Airflow stopped. The PostGIS fixture tests simulate stale and expired publications. No physical phone or hosted CI run was used.

## Try the Lornie route

[Desktop navigation](navigation.png) · [Phone browser navigation](navigation-phone.png) · [Native development clients](../../native/README.md) · [Release checks](../research/release.md)

Use the [reviewed graph](../../web/routing/README.md) with the local map database. Open **Plan route**, select **Use Lornie example**, choose walking or cycling and press **Calculate route**. The trial covers 656 m. Use **Prefer PCN** to change the score. This corridor has a single path. The wider connector overlays include planning evidence and do not establish navigable access.

For a stationary browser demo, use a simulated geolocation of latitude 1.340493, longitude 103.822176 and accuracy 4 m. Press **Start navigation** and grant foreground location access. The screenshots use this simulated fix through the code-server proxy. Without a reliable fix the app pauses guidance. Speech is off until **Enable voice**. Choose **End navigation** to return to the planner. Server calculation sends stops and preferences when enabled. Leave it off for local calculation.

This is a software trial. No live closure feed or field verification is available. Do not rely on this route for travel.

## Northeast review · ticket 32

Use the separate trial on this VPS at `/proxy/3001/`. Port 3000 keeps the previous Lornie publication. Run a new trial with the [publication instructions](../../pipelines/README.md#northeast-routing-trial). The region selector requires the northeast graph for the additional examples.

1. Choose **Plan route**. In **Trial section** select **Punggol PC north**, then press **Use Punggol PC north example** and **Calculate route**. The route follows 1,340 m of waterfront. Repeat with **Sengkang Riverside** for a separate 378 m path. [Punggol phone preview](punggol-trial.png).
2. Choose **Serangoon fork** and apply its example. Set **Score tolerance** to **50%**. Choose **Neutral**, calculate, then select **Prefer PCN** and calculate again. Both options appear in each result. Select either route to see its geometry in blue, or highlight the connector portion.
3. Compare the two views below. The selected endpoints on the park branch are the same. The longer option goes to the junctions and follows 75.4 m of the parallel connector. The PCN share uses NParks Tracks classifications. [The evidence review](../research/gate.md#northeast-trial--16-december-2026) explains why another map may call both branches connectors.

| [Neutral · 65 m, 0% PCN](serangoon-short.png) | [Prefer PCN · 92 m, 82% PCN](serangoon-pcn.png) |
| --- | --- |
| ![Blue route along the inner park path](serangoon-short.png) | ![Blue route on the connector by the river](serangoon-pcn.png) |

The sections are disconnected. A missing link returns a failure. Do not infer that a route is possible along an entire displayed connector or the full North Eastern Riverine Loop. Existing, planned and unverified overlays remain independently selectable in **Park connectors**. No live closures or field verification.
