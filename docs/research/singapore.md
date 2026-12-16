# Singapore planning evaluation · 16 December 2026

[Open the prototype](../prototype/README.md) · [Rebuild](../../pipelines/national.md) · [Decision](gate.md#arbitrary-singapore-trips--16-december-2026)

The earlier northeast examples used short, reviewed sections to demonstrate routing. Arbitrary pins need streets and paths between connectors. The private planner now uses a separate [BBBike OSM snapshot](../../pipelines/osm.json) from 12 December 2026, accessed 16 December. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Each successful calculation links to the matching database. See [source obligations](osm-trial-rights.md). NParks Tracks, Loop and URA lines remain separate overlays. A planned line alone creates no routing edge.

## Measured coverage

Publication `8e049f29ac2bed3159b069bfc22c5c7ed8337517a0ef341bf8621e222262baeb` expires 15 January 2027 at 00:00 UTC. The JSON envelope occupies 35,346,200 bytes and Bun gzip uses 11,012,997 bytes. The build took 32 seconds here.

Across 601,621 vertices and 681,539 links, walking covers 12,324.9 km and bicycle itineraries including dismounts cover 6,940.7 km. Both totals count a segment once per eligible mode, irrespective of direction. They overlap. The 282.0 km with connector tags or names is a heuristic across both modes. Unknown edges may also be connectors. No claim of complete PCN coverage.

The graph retains the largest strongly connected component for each mode. Disconnected islands, restrictive access rules, omitted turn movements and missing tags can exclude real trips. Pins project to the nearest eligible segment within 250 m. This straight-line offset can cross a barrier, waterway or different level. No approach is added. Missing closure data, inferred road access, pushing permissions and cycling suitability need field checks. Navigation remains disabled.

## Results

- [Thirty independent comparisons](routing/national.txt) matched within 0.001 score units. SciPy computed directed shortest paths for five pairs of network vertices with neutral and PCN costs, plus both riding variants for cycling. The tests validate best scores. They do not establish access, snapping accuracy or the quality of alternative paths.
- [Eight arbitrary pairs](routing/pins.txt) yielded seven walking and six cycling trips. The Sentosa endpoint missed both networks and the Changi endpoint missed cycling. These selected points cannot estimate islandwide success rates. The first three numeric rows give the mode or PCN bit mask, kilometres and link count. The riding columns give total and pushed metres with Prefer riding. For Jurong East to Marina Bay the shortest bicycle trip included 7,636 m pushing. Weighting pushed distance by 3.125 reduced it to 796 m and increased total distance from 16,209 to 20,386 m.
- Chromium through a temporary authenticated code-server proxy used two map clicks at each viewport, Prefer PCN and then Prefer riding for cycling. Six calculations issued six graph GETs and zero route POSTs. Time from Calculate to the download link in seconds was 3.41 walking and 1.07 cycling at 1280 × 850, 1.47 and 0.64 at 390 × 844, and 1.47 and 0.48 at 320 × 568. The first run transferred the graph. Later runs could reuse it. All used the same VPS browser, including phone-sized windows. These single samples include UI and network latency. Large arrays and synchronous searches can still stall a device.
- The [browser replay](routing/browser.py) matched visible cycling scores, distances and stops for local, cached after a reload with the graph request blocked, and explicitly consented server computation. Only opt-in sent a POST. This exercise assumes the app and basemap still load. Cache storage depends on browser support, available space and a secure context. A rejection or expired publication prevents reuse.

## Reproduce

From the root, with the [prototype environment](../prototype/README.md#restart-on-the-vps) exported, Playwright Chromium installed and the local preview running, use the following commands.

```sh
graph="$APCN_GRAPH_DIRECTORY/$ALWAYSPCN_PUBLIC_GRAPH.json"
uv run docs/research/routing/national.py "$graph"
bun docs/research/routing/pins.ts "$graph"
uv run docs/research/routing/browser.py http://127.0.0.1:3002/
(cd web && bun test --timeout 30000 routing/national.test.ts && uv run routing/browser.py)
```

Review corrected restrictions on vehicle access and pushing through walking restrictions, rechecked cache expiry after a delayed request, unified the stop limit and verified restored preferences. The web and native planners both consume the Routing plugin contract. Device sign-in, physical rendering, background behaviour and real access remain open in [release evidence](release.md).
