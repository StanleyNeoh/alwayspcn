# AlwaysPCN2 product and engineering audit

29 December 2026 · Baseline `d15aaec` · [Original AlwaysPCN at b217b20](https://github.com/StanleyNeoh/alwayspcn/tree/b217b2001398106e8bfd7ea5f8b84e4ee5414726) · [PCN and Cycling Paths Singapore](https://pcncyclingsingapore.wordpress.com/)

[Implementation and verification](upgrade-verification.md) covers the later interface revisions, road penalties and country-wide street check. The findings below describe the starting point. The acceptance criteria reflect the single Singapore configuration adopted on 30 December.

## Recommendation

Make the first visit useful for a cyclist or walker in Singapore. They should be able to see the network, locate a path, select two stops and decide whether a detour is worth taking. Keep the stronger access model, plugin boundaries and device-first privacy of AlwaysPCN2. Recover direct endpoint input, non-blocking computation and a readable legend from the original.

Invest first in data delivery and legibility. A framework rewrite would leave both problems intact. The baseline Bun app used typed DOM modules and MapLibre GL. Its dedicated [Expo client](../native/App.tsx) used React Native, a native renderer, secure storage, location and speech integrations on Android and iOS. Reuse these clients and shared TypeScript contracts. [Tauri](https://v2.tauri.app/start/frontend/) would also require a separate HTTP service for the Bun and database endpoints, a WebView renderer and new device integration tests. Revisit it if a common web shell becomes more valuable than the existing native integrations. Next.js is relevant to the [earlier UI](https://github.com/StanleyNeoh/alwayspcn/tree/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src), with no dependency on it in this web client.

## Comparison from code and data

| Area | Original AlwaysPCN | AlwaysPCN2 before this work | Decision |
| --- | --- | --- | --- |
| First visit | Packaged KML-derived graph and separately generated road GeoJSON | Working basemap, but `api/pcn` and `api/graph` return 503 on a clean checkout. Empty trials still offer calculation. | Deliver a usable starting publication, with clear recovery when unavailable. |
| Planning | Next.js, Leaflet, place and coordinate fields, layer key, settings and weights | Camera sharing, pin picking, waypoints, profiles, up to three alternatives, dismounts, saved items, permissions | Bring place and coordinate entry into the planner. Keep map selection and comparisons. |
| Routing | [Builder](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/scripts/build-network.mjs) rounds coordinates, emits bidirectional edges and includes Future Network. [Fallback](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src/lib/routing.ts) can bridge 400 m to major roads, including motorways. The connector percentage includes future and cycling lines. | [National graph](../pipelines/national.py) uses shared OSM nodes, directed permissions, turn exclusions, a largest component per mode and a 250 m snap bound. PCN tags are incomplete. | Keep display geometry independent of access. Show offsets, dismounts and unknown coverage. No invented links or national navigation. |
| Responsiveness and privacy | [Worker on selected devices](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src/hooks/use-route-engine.ts), server selected on phones and unknown hardware | [Local execution](../web/routing/execution.ts) respects consent but decodes and solves synchronously on the UI thread. Each pin scans all compact links. | Isolate expensive local work, make cancellation effective and retain explicit opt-in for server calculation. |
| Data | July graph has 44,552 vertices and 45,072 segments. Separate July Overpass file has 83,577 road features. | Four reviewed NParks and URA inputs in PostGIS, dated trial graph outside Git. LTA exists in the research catalogue only. | Add LTA, park paths and road context. Measure coverage against the guide. Keep provenance per source. |
| Operations | KML rebuild and age check for roads | [Manual DAG](../pipelines/dags/tracks.py), local filenames, exact hashes, atomic SQL activation and incremental assessments. Graph digest baked into clients. | Keep the replay path. Add an independent lightweight refresh with automatic checks, version promotion, monitoring and rollback. |
| Mobile | Browser-focused | Expo supports both platforms but its overlay refresh depends on bounds changes. No physical-device release evidence. | Share data contracts, version changes and expiry behavior. Verify bundles and keep device gates open. |

## Observations and priorities

**P0 · Coverage and truthfulness.** The [guide](https://pcncyclingsingapore.wordpress.com/) is a community map. It distinguishes parks, cycling paths, rail and island corridors, mountain bike routes, works, diversions and closures. Its embedded map is separate from the WordPress HTML. The name of the earlier KML and its description point back to the guide. Treat it as community evidence, regardless of the old product description.

| KML line folder | July file in the original repository | Guide export observed 29 December |
| --- | ---: | ---: |
| Park Connector Network | 441 | 449 |
| Cycling Path Network | 1,499 | 1,550 |
| Closures and Diversions | 203 | 217 |
| Mountain Bike Trails | 90 | 90 |
| Future Network | 264 | 265 |

Counts are LineStrings per folder. The original also contains three custom composed lines. The current reference has 1,084 point markers in other folders. Markers are outside this line comparison. The original builder takes only three folders. The reference digest was `eb28fa1274e348f3580fd7584c7cf1181f850bf33b28c5da4b5d0c43d4bb9030`. Do not infer redistribution permission from [export availability](https://support.google.com/mymaps/answer/3109452?hl=en) or the public repository. Keep the community export out of distributed snapshots and support local import for authorized use. Review [Maps terms](https://www.google.com/help/terms_maps/) and contributor permission before wider use. Include a direct link to the current guide.

**P0 · No one official dataset is a substitute.** A 10 m interval screen of the guide in EPSG:3414, sampling at 5 m from the start of each interval (capped at the endpoint, midpoint for lines under 10 m), found 16,719 of 46,005 park-network samples within 15 m of NParks connector Tracks. Adding Loop raised this to 32,457. NParks park tracks and LTA raised it to 39,012. For cycling paths LTA alone covered 42,362 of 53,578 samples at the same tolerance, rising to 43,360 with all three datasets. Parallel paths can match and two levels can coincide. These are sample proximity tests only. They cannot establish length, connectivity, permission or opening. Exclude URA plans from this comparison.

**P0 · Publication drift.** Fresh downloads of [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view), [URA connector](https://data.gov.sg/datasets/d_cebde179d5cd6b85be36d618c8fe3b85/view) and [URA cycling](https://data.gov.sg/datasets/d_8fd4e04e7058ee19521d123caf28a855/view) differ in bytes from all three pinned manifests. [Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view) matches. A changed digest alone does not prove changed geometry. [BBBike](https://download.bbbike.org/osm/bbbike/Singapore/) now serves a 26 December OSM snapshot instead of 12 December. The previous route package expires 15 January. Scheduling the manual DAG unchanged would either replay old data or reject these files. Preserve historical pins and section evidence. Keep source dates distinct from last successful retrieval.

**P1 · Interaction.** At 1366 × 850, brand, secondary destinations, search, style, account, two shortcuts, controls and credits occupy separate islands. The central task is a small lower-corner button. At 390 × 844 the trial planner scrolls before the destination appears. At 320 × 568 the sheet obstructs the compass target. The cursor changes are easy to miss. The [national result](prototype/singapore-mobile.png) gives raw scores and graph IDs more space than comparative costs. Colors alone carry status. Reloading line controls each minute replaces focused inputs. Shared styles need readable type, visible focus, non-color cues, restrained motion, sufficient touch areas and layout checks with the sheet open.

**P1 · Reliability and release.** Source attribution can crowd out the map on phones. Failure of a tile provider, account service or refresh should leave unrelated work intact. A browser with no WebGL still needs a recovery message. Browser code, mobile bundles and PostGIS read paths need independent validation. [CI](../.github/workflows/web.yml) initially runs only web types and the mapping browser suite. Existing sign-in, retention, budget, permissions and field-validation items in the [release checklist](research/release.md) remain relevant. No penetration test, external account sign-in or physical accessibility evaluation was performed.

## Requirements for the upgrade

| ID | Functional requirement and acceptance check |
| --- | --- |
| F1 | A guest can explore Singapore and calculate a real walk or ride without database or scheduler setup. The planner and API run at the root of the same origin. |
| F2 | Show NParks connectors and park tracks, loops, LTA cycling, URA plans and separate OSM road context. Inspect a line for evidence, permissions and freshness. Change visibility independently. |
| F3 | For an authorized guide export, account for every park-network and cycling-path line. Keep closures, diversions, trails and future lines distinct. Expose missing or excluded inputs in a report. |
| F4 | Enter both endpoints by name, coordinates or map, edit ordered stops, reverse, compare distance, time, PCN coverage and pushing, and highlight the selected route. Give useful errors for unreachable pins. |
| F5 | A single command checks upstream versions, retrieves, validates and activates changes. A cron deployment can call it unattended. Report per-source status, keep previous versions and permit rollback without rebuilding the web client. |
| F6 | Android and iOS development clients consume the same layer semantics and valid graph versions. Preserve local cache checks and explicit server choice. |

| ID | Nonfunctional acceptance check |
| --- | --- |
| N1 | Reject invalid schema, coordinates, identity, status, stale or implausibly incomplete input. An interrupted write never replaces the last good publication. Repeating the same input is idempotent. Test corrupt, missing, expired and concurrent cases. |
| N2 | Keep source files and derivative versions traceable. Preserve required credits and dates under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) and keep [OSM](https://www.openstreetmap.org/copyright) databases and download separate. Do not treat map lines as permission or live closures. |
| N3 | Route selection works at 320, 390 and desktop widths, by keyboard and touch, with reduced motion and no horizontal overflow. Target 44 CSS px for primary touch controls. Check contrast, focus, name and status announcements. |
| N4 | The national graph is fetched on demand, reusable after validation and cancellable. Local route requests send no stops to the server. Keep provider lookups explicit. Do not log coordinates, temporary URL signatures or keys. |
| N5 | Verify fresh setup, real Singapore data, a failed refresh, root-relative assets and workers, cached results, browser and native types and tests, and both Expo exports. Cover guest behavior and explicitly enabled account services. Record deployment and device limitations separately. |

## Design direction

Treat the map as the main view. Frame the action rail like a Singapore cycleway sign, with a clear route symbol, a continuous two-stop line and a small network key that shares the map's strokes. Use deep green `#073f38`, connector green `#00845e`, cycle blue `#176ac5`, rail violet `#7952ad`, warning rust `#ac431e` and white. Use Manrope for controls and headings, tabular figures for metrics and a compact monospace face only for technical identifiers. Put actions near search on desktop and within thumb reach on mobile. Keep local calculations, initial source loading and errors understandable without exposing engine internals.

## Baseline evidence

Both TypeScript checks passed. Bun ran 50 web tests with 9 fixture skips and 20 native tests. Isolated PostgreSQL 15 and PostGIS 3.3 ran 33 Python tests with 4 input skips. Playwright Chromium ran 53 mapping and 2 Singapore planner checks. A separate clean-start check reproduced the unavailable layer. An axe scan of the initial map, route and layer states at 1366 and 320 found the narrow planner compass target issue. Passing these samples does not establish full accessibility or real-world access. The older app comparison used the specified commit's code, data and screenshots.
