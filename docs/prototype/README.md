# Try the guest map

Run from the repository root with Bun 1.4.5. Open [the local workspace](http://127.0.0.1:3000/) in a WebGL 2 browser. Restart after editing the source.

```sh
cd web
bun install --frozen-lockfile
bun run dev
```

With code-server on the same VPS, open `/proxy/3000/` under your signed-in code-server URL. Keep the trailing slash so the browser resolves scripts, styles and the map worker inside the proxy. The Bun server can stay on loopback.

This [local trial](../research/gate.md) uses MapLibre GL JS. Light and Dark are custom styles using [OpenFreeMap](https://openfreemap.org/) vector tiles, © [OpenMapTiles](https://openmaptiles.org/), data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Classic OSM uses [standard raster tiles](https://operations.osmfoundation.org/policies/tiles/). Each provider receives requests for the area you view. Availability varies. Use the public services for manual review only.

Use **Map style** in the top right to choose **Light**, **Dark** or **Classic OSM**. The map keeps your location marker, zoom and orientation when switching. A fresh page opens in Light. Zoom in for street names and paths. Neither simplified style shows every map feature.

## Walkthrough

1. Open as a guest. Singapore should fill the screen immediately. Drag to pan and try pinch, wheel or the zoom buttons. Check the scale and linked credit at the bottom.
2. Tab to the map. Use arrow keys to pan and Shift with left or right to rotate. Press the compass to bring north back to the top.
3. Select **Locate me** to request a single position. A denial leaves the map usable. If you grant access, a blue dot marks the position and the map zooms in. Nearby tile requests can reveal the area to the provider.
4. Repeat at phone width. Check how comfortably you can reach each control and whether any labels or controls obscure your view.

[Owner review is pending](../../.scratch/alwayspcn/issues/06-prototype-the-guest-map-as-a-plugin.md). The desktop and phone previews use Chromium at 1280 × 800 and 390 × 844. Physical devices remain untested.

![Desktop map of Singapore with controls on the lower right](desktop.png)

![Phone map of central Singapore with visible attribution](phone.png)

![Dark map on a phone](dark.png)

## Repeatable checks

From `web/`, with Bun dependencies installed, use uv and Python 3.11 or newer. On Linux add `--with-deps` to the browser installation command if system libraries are missing.

```sh
bunx tsc
uvx --from playwright==1.66.0 playwright install chromium --only-shell
uv run mapping/browser.py
```

The browser suite runs an isolated server on a random loopback port. It intercepts tile requests with synthetic images and exercises location with simulated permissions. It requires no account, routing graph, API or Airflow. The [replacement test](../../web/mapping/browser.py) registers a notebook through [the same interface](../../web/shell.ts) as [the guest entry point](../../web/guest.ts), checks permission scope and closes the workspace.
