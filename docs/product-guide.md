# Using AlwaysPCN

[Open the local map](http://127.0.0.1:3000/) after [starting the app](../README.md#run-locally).

## Plan a trip

1. Choose **Plan route**. The bicycle is selected initially. Choose the footprints to walk.
2. Pick **From** and **To**. Enter a place, address, six-digit Singapore postal code or `latitude, longitude`. Choose a suggestion or press Enter. You can also tap the map. The active field has a green outline. The crosshair beside **From** requests your location.
3. Compare the routes under the stops. Tap a result to see it on the map.

Try **Marina Barrage** to **West Coast Park** to compare three cycling routes on the starter map with the default road penalties. You can also start from **Search places**, select your destination and choose **Directions**.

**Locate me** shows your position once. On a phone or laptop you can tap it again to update the pin. The planner does not track your progress, give turn-by-turn directions or reroute as you move.

[From and To on a phone](screenshots/from-to-mobile.png) · [Route choices](screenshots/route-mobile.png)

### Find an address or place

Try `560123` or `Blk 123 AMK Ave 6` for your start and `AMK Hub` for your destination. **Search places**, **From**, **To** and intermediate stops use the same local search. It accepts leading zeroes such as `098585`, familiar names such as `Vivo City`, station codes such as `NS17` and categories such as `supermarket Bishan`. Nearby branches appear first among otherwise similar matches. Check the address and postal code under each result.

Coverage depends on OpenStreetMap. A building pin may be some distance from the entrance. When a place is missing, try a nearby landmark or tap the map. The full catalogue comes with **Map layers**. You can hide paths while keeping that tool enabled. With the tool disabled or its data unavailable, the built-in landmarks and coordinates still work.

### Change the stops

Select a field to replace it. Use the double arrow to reverse the trip. **Add stop** inserts a waypoint before the destination. Move or remove intermediate stops with their arrows and ×. The circular arrow clears the trip. On a small screen, use the down arrow to collapse the panel and see more of the map.

## Compare routes

Each numbered row shows estimated time, distance and the share of the route identified as part of the Park Connector Network (PCN). Select a row to see the route and its legend together. The selected row has a check mark.

- **Green** traces known park connectors.
- **Purple** traces the rest of the route, including paths with unknown PCN status. These sections count toward the total distance.
- **Orange dashes** mark where cyclists need to get off and push their bikes. The distance is the total across those sections. The colour underneath still shows whether the section is a known connector. Walking routes omit the dismount markers.

The first choice has the lowest weighted cost. Up to two distinct alternatives can appear within 20% of that cost. A route with fewer minutes can appear second. **Route details** includes the distance from each selected pin to its matched point on the network and the underlying graph download.

### Road penalties

Select **Adjust road penalties** beside the suggestions or the sliders icon in **Plan route**. Each slider multiplies the length of one type of road or path when comparing options. Higher multipliers make that type costlier. Use **Reset** to restore all defaults and **Done** to return to the trip.

| Road or path | Default |
| --- | ---: |
| Park connectors | 0.50× |
| Cycling paths | 1.00× |
| Footpaths | 3.00× |
| Local roads | 2.50× |
| Secondary roads | 2.20× |
| Major roads | 2.50× |

For example, 1 km of park connector at 0.50× and 500 m of cycling path at 1.00× have the same cost. The displayed distance remains 1 km or 500 m. A multiplier applies once per section. A cycling section where you must push your bike uses the footpath multiplier even if it follows a connector.

Settings stay on the device. All sliders range from 0.10× to 5.00× in steps of 0.05×. No value opens a restricted path. The [settings screenshot](screenshots/penalties-mobile.png) shows the controls.

## Inspect connectors

Open **Map legend** at the bottom left to see the colours and line styles for the enabled layers at this zoom. Sources that share a style appear together. Choose **Manage layers** or open **Map layers** to change what you see. [See the legend on a phone](screenshots/legend-mobile.png).

**Everyday** starts with park connectors, connector loops, reviewed existing sections, the Round Island Route and the Rail Corridor. It also shows LTA cycling paths, OSM cycleways and URA existing cycling. Zoom in to see park tracks. Where the community guide is available, its paths, corridors, reported closures and diversions are included.

**OSM connectors** are paths identified as park connectors in OpenStreetMap by their name, tags or route membership. Both **Everyday** and **Connectors** include them. Saved layer choices take priority. Select **Everyday** to restore the defaults. To compare the [overlapping sources](../web/pcn/README.md#layer-overlap), toggle **OSM connectors** under **Connectors & paths**. Tap a line for its source and details. **Data sources** lists dates, licences and sources. An orange dot on Layers indicates a data issue.

Some layers show future projects, conflicting records and community reports. The optional **Community** layer needs a [local guide import](network-operations.md#community-map). Closures and diversions are dated reports. The routing graph uses separate OpenStreetMap access and connectivity information. It cannot check live closures. Follow current signs and check conditions before travelling.

## Share a location

Select a line and choose **Segment link** to share the map view and the segment in that release. After the release changes the view can still open, but the segment may need to be selected again. **Search places → More search options → Map link** shares the current view. Select a local result for its **Place link**. These links do not include a planned trip.

## Choose your map tools

On the web, sign in and open **Menu → Plugins**. The **Enabled** switch adds or removes each tool from your workspace. Select an enabled tool’s name to open its panel.

- **On map** gives the tool a button on the map. If both spaces are in use, choose which button to replace. The displaced tool stays enabled in **Menu**.
- **Menu only** keeps the tool in **Menu** and frees its map button. You can change this in **Plugins** or in the tool’s own panel under **Map layers → Appearance**, **Plan route → Route settings** or **Rainfall**.
- **Plugins** manages the other tools. It can have a map button too. It always stays available through **Menu**.

Hiding a layer changes what is drawn on the map. It leaves the tool available. Signed-in users can sync workspace preferences. Trip inputs stay in the open planner and road penalties stay on the device.

## Get the mobile apps

On the web, open **Menu → Mobile apps** or visit [the local apps section](http://127.0.0.1:3000/#apps). Each platform shows **Download** when the site has a link for that release. If you see **Not yet available**, you can still plan trips in your phone’s browser.

## Privacy and connectivity

- Place suggestions and route calculation run on your device by default. The app retrieves map data, so tile and viewport requests can reveal the area being viewed. An external place provider, when explicitly used, receives the search.
- The first calculation needs a graph download. An already loaded app can reuse a valid cached graph during a connection failure. Expired or withdrawn releases are rejected. A complete offline map is unavailable.
- In **Route settings**, open **Calculation** on web and enable **Calculate on server** to opt in. Only the separate calculate button sends the stops, travel mode and penalties. The choice persists on that device. Turn it off to return to automatic local calculation.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| No match | Use a nearby station, coordinates or a map tap. Address coverage varies. |
| Stop is too far away | Move it to a nearby accessible path. Each stop must match an eligible segment within 250 m. |
| No alternative | Adjust the road penalties or move a waypoint. Some areas have only one viable connection. |
| Calculation interrupted | Retry locally. A slow device can use server calculation with permission. |
| Stale or missing layers | Open **Data sources**. Check the connection and the [refresh status](network-operations.md#monitoring-and-recovery). |
| Blank map | Enable WebGL 2, check tile connectivity and reload. |
