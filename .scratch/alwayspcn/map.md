# AlwaysPCN delivery plan

[Product specification](spec.md) · [First visual prototype](issues/06-prototype-the-guest-map-as-a-plugin.md) · [Source-to-map demo](issues/09-inspect-published-pcn-paths-on-the-map.md)

This is a provisional backlog. Reassess scope and sequencing after the first runnable prototype. No visual design sign-off is implied. Start discovery and provider evaluation independently. Research evidence gates the implementation choices.

## Current checkpoint

The [Singapore planner](../../docs/prototype/README.md) now accepts arbitrary map pins across the connected network. See the [coverage and test results](../../docs/research/singapore.md). Physical device and field verification remain open under 26 and 30. Ticket 31 holds public release.

## What to review first

- **06 · Open the map** — Try the responsive guest map and inspect desktop and phone previews. Check how it feels to move around and reach controls. The Mapping Plugin must work before Routing exists.
- **09 · Inspect a real path** — Select a PCN segment, check its source and hide the Layer. Repeat with Airflow stopped.
- **16 · Try a preference** — Compare the neutral shortest path with a connector-friendly trip. Check whether the explanation makes the detour understandable.

## How to work

Use the first open, unclaimed issue whose blockers are resolved. Claim it before work. For executable behavior use one failing public-interface test at a time, implement the minimum passing change and rerun regressions. For research, attach reproducible evidence and distinguish verified results from unknowns. Record feedback under Comments. The issue files hold current status.

## Research

| Ticket | Blocked by | What it delivers |
| --- | --- | --- |
| [01 · Catalogue Singapore data sources](issues/01-catalogue-singapore-data-sources.md) | None | Run repeatable discovery and produce a searchable inventory plus a human report for the planned and candidate plugins. |
| [02 · Compare basemaps and place search](issues/02-compare-basemaps-and-place-search.md) | None | Demonstrate attributed Singapore tiles and forward and reverse search in a disposable evaluation, then recommend providers. |
| [03 · Validate PCN connectivity](issues/03-validate-pcn-connectivity.md) | 01 | Reconcile permitted network samples and document where routes can be trusted. |
| [04 · Benchmark routing and graph delivery](issues/04-benchmark-routing-and-graph-delivery.md) | 03 | Produce repeatable route and memory comparisons that inform engine and loading choices. |
| [05 · Decide whether implementation can proceed](issues/05-decide-whether-implementation-can-proceed.md) | 01, 02, 03, 04 | Give the project owner a defensible go or no-go decision backed by the research outputs. |

## Web and data

| Ticket | Blocked by | What it delivers |
| --- | --- | --- |
| [06 · Prototype the guest map as a plugin](issues/06-prototype-the-guest-map-as-a-plugin.md) | 05 | Launch a runnable responsive map through a registered Mapping Plugin so the owner can evaluate the first visible experience. |
| [07 · Find and inspect a place](issues/07-find-and-inspect-a-place.md) | 06 | Search from the map, select a result and inspect it in an accessible panel or sheet. |
| [08 · Publish the first PCN dataset](issues/08-publish-the-first-pcn-dataset.md) | 05 | Run a permitted PCN source through ingestion and validation to a readable publication. |
| [09 · Inspect published PCN paths on the map](issues/09-inspect-published-pcn-paths-on-the-map.md) | 06, 08 | Load published PCN geometry through a stock overlay plugin using public map and dataset capabilities. |
| [10 · Refresh affected descendants only](issues/10-refresh-affected-descendants-only.md) | 08 | Propagate a meaningful upstream change through a derived publication while preserving unrelated outputs. |
| [11 · Sign in and return to a guest workspace](issues/11-sign-in-and-return-to-a-guest-workspace.md) | 06 | Offer contextual Google sign-in and restore the correct workspace on cancellation, success and logout. |
| [12 · Inspect dataset evidence in admin](issues/12-inspect-dataset-evidence-in-admin.md) | 08, 11 | Open the protected web console at Datasets and trace one published version to its source. |
| [13 · Recover a failed publication](issues/13-recover-a-failed-publication.md) | 10, 12 | Let an authorized operator recover a failed refresh while readers keep a permitted publication. |
| [14 · Publish a compatible routing graph](issues/14-publish-a-compatible-routing-graph.md) | 08 | Generate a mode-aware graph and compatible attribute artifacts from permitted sources using the publication pipeline. |

## Routing and plugins

| Ticket | Blocked by | What it delivers |
| --- | --- | --- |
| [15 · Plan a walking or cycling route locally](issues/15-plan-a-walking-or-cycling-route-locally.md) | 06, 14 | Choose map endpoints and travel mode in the Routing Plugin, then show a shortest eligible route on the map. |
| [16 · Tune and explain a route](issues/16-tune-and-explain-a-route.md) | 15 | Adjust a compact set of presets and signed weights and inspect the route trade-offs. |
| [17 · Compare distinct route alternatives](issues/17-compare-distinct-route-alternatives.md) | 16 | Let a planner choose a score tolerance and compare up to three materially different eligible routes. |
| [18 · Visit ordered waypoints](issues/18-visit-ordered-waypoints.md) | 15 | Add, remove and reorder intermediate stops on the map and replan in the chosen order. |
| [19 · Recover from interrupted routing and opt into server calculation](issues/19-recover-from-interrupted-routing-and-opt-into-server-calculation.md) | 15 | Recover safely on a constrained device and let the user explicitly select server calculation. |
| [20 · Control plugin access and dependencies](issues/20-control-plugin-access-and-dependencies.md) | 11 | Browse one flat library, approve required activations together and manage guest defaults through protected controls. |
| [21 · Restore workspace choices across devices](issues/21-restore-workspace-choices-across-devices.md) | 09, 20 | Change plugins, pins and layer settings in one client and recover them in another session. |
| [22 · Save and recover plugin objects](issues/22-save-and-recover-plugin-objects.md) | 11, 16 | Save a place, route and named Routing Profile through a shared Saved interface. |
| [23 · Deliver a second data-backed plugin](issues/23-deliver-a-second-data-backed-plugin.md) | 08, 20 | Use the approved shortlist to demonstrate a materially different capability such as a weather-only Layer. |
| [24 · Request directions from another plugin](issues/24-request-directions-from-another-plugin.md) | 07, 15, 20 | Offer Directions on an eligible feature using the public action contract. |
| [25 · Verify the responsive web beta](issues/25-verify-the-responsive-web-beta.md) | 07, 09, 13, 16, 17, 18, 19 | Demonstrate the beta path from source refresh through an attributed map to a customized trip and recovery. |

## Navigation and release

| Ticket | Blocked by | What it delivers |
| --- | --- | --- |
| [26 · Run shared workflows on native clients](issues/26-run-shared-workflows-on-native-clients.md) | 06, 15, 20 | Launch development builds on Android and iOS using shared plugin contracts and the same application API. |
| [27 · Follow live foreground progress](issues/27-follow-live-foreground-progress.md) | 15 | Start, follow and end a route with foreground location where available. |
| [28 · Present turn instructions and voice guidance](issues/28-present-turn-instructions-and-voice-guidance.md) | 27 | Show upcoming maneuvers and deliver optional voice prompts as the traveler advances. |
| [29 · Reroute after sustained deviation](issues/29-reroute-after-sustained-deviation.md) | 16, 27 | Recover from an actual departure while keeping the chosen route preferences. |
| [30 · Field-test native background guidance](issues/30-field-test-native-background-guidance.md) | 26, 28, 29 | Continue navigation with approved background permissions and recover safely after suspension. |
| [31 · Verify release parity and recovery](issues/31-verify-release-parity-and-recovery.md) | 21, 22, 23, 24, 25, 30 | Produce a release decision supported by client parity and operational recovery evidence. |

## Decisions-so-far

- [02 · Basemap and search](issues/02-compare-basemaps-and-place-search.md) — OSM raster and Photon worked for a disposable trial. Keep reverse labels separate from selected coordinates. Production hosting and OneMap rights remain open.
- [01 · Catalogue](issues/01-catalogue-singapore-data-sources.md) — Use NParks Tracks for connectivity research. Of 2,765 connector features, 357 prohibit cycling and 19 lack cycling permission data. Rainfall is a candidate second Layer.
- [03 · Connectivity](issues/03-validate-pcn-connectivity.md) — 2,497 of 4,759 parts fit one way at 5 m. Seventeen cycling permissions conflict with steps. Withhold automatic enrichment and keep unverified gaps out of routes.
- [04 · Routing](issues/04-benchmark-routing-and-graph-delivery.md) — Prototype lazy source partitions. Complete, partitioned and pgRouting scores agreed on 17 cases. Endpoint-only clipping missed a shorter trip. Device budgets remain open.
- [05 · Research decision](issues/05-decide-whether-implementation-can-proceed.md) — GO for local foundation. Start 06 and pause for owner review. Hold graph publication, public routing and sustained provider traffic.
- [06 · Guest map](issues/06-prototype-the-guest-map-as-a-plugin.md) — [Try the prototype and inspect both previews](../../docs/prototype/README.md). Mapping runs independently through ordinary registration. Pause for owner review.
- [07 · Places](issues/07-find-and-inspect-a-place.md) — Search 16 local landmarks immediately. Photon requires manual submission. Map and local feature links work under the proxy.
- [08 · PCN publication](issues/08-publish-the-first-pcn-dataset.md) — [Run the pipeline](../../pipelines/README.md). Read 2,765 NParks connectors through PostGIS independently of Airflow. Preserve unknown permissions and restrict expired geometry.
- [09 · Inspect PCN](issues/09-inspect-published-pcn-paths-on-the-map.md) — [Inspect Kallang with Airflow stopped](../../web/pcn/README.md). Include [indicative Loop geometry for Punggol and other gaps](../../docs/research/gate.md#punggol-coverage-review). Compare [URA alignments and cycling status](../../docs/research/gate.md#master-plan-comparison) separately. Use [status presets and exact URA duplicate handling](../../docs/research/pcn-status-sources.md). [Reviewed PCN sections](../../docs/research/pcn-status-sources.md#section-review) have separate filters and evidence. Use versioned segment links and adjustable paths. Warn on stale publications and remove expired geometry.
- [10 · Incremental publication](issues/10-refresh-affected-descendants-only.md) — [Refresh independent assessments](../../pipelines/README.md#incremental-pcn-assessments) from relevant attributes, recheck concurrent changes and preserve exact lineage. Urgent updates can publish immediately.
- [11 · Sign in and return to a guest workspace](issues/11-sign-in-and-return-to-a-guest-workspace.md) — [Google configuration and session checks](../../../web/accounts.md) cover guest, cancellation, expiry, logout and role enforcement.
- [14 · Publish a compatible routing graph](issues/14-publish-a-compatible-routing-graph.md) — [Lornie publication](../../../pipelines/README.md) is limited to the reviewed 656 m trial.
- [15 · Plan a walking or cycling route locally](issues/15-plan-a-walking-or-cycling-route-locally.md) — Local routing uses Mapping’s Sketch capability and defers graph loading until calculation.
- [12 · Inspect dataset evidence in admin](issues/12-inspect-dataset-evidence-in-admin.md) — [Admin inspection](../../../web/admin/README.md) verifies administrator authorization, source metadata, actual history and lineage without a running scheduler.
- [20 · Control plugin access and dependencies](issues/20-control-plugin-access-and-dependencies.md) — [Plugin controls](../../../web/accounts.md) include dependency confirmation, audited availability, server authorization and revocation.
- [16 · Tune and explain a route](issues/16-tune-and-explain-a-route.md) — Session weights, Prefer PCN and highlighting are available through Routing.
- [17 · Compare distinct route alternatives](issues/17-compare-distinct-route-alternatives.md) — [Route comparison](../../../web/routing/README.md) uses an inclusive tolerance and provisional 80% shared-distance cutoff.
- [13 · Recover a failed publication](issues/13-recover-a-failed-publication.md) — [Recovery](../../../web/admin/README.md) passed with disposable PostGIS, a scheduler simulator and an Airflow backfill DAG run.
- [21 · Restore workspace choices across devices](issues/21-restore-workspace-choices-across-devices.md) — [Account workspace](../../../web/accounts.md) restores settings, plugin choices and ordered pins at login or reload.
- [18 · Visit ordered waypoints](issues/18-visit-ordered-waypoints.md) — Ordered stops support backtracking and leg-specific errors without losing inputs.
- [23 · Deliver a second data-backed plugin](issues/23-deliver-a-second-data-backed-plugin.md) — [Rainfall](../../../web/weather/README.md) is an account-only optional point layer with five-minute request spacing per process.
- [19 · Recover from interrupted routing and opt into server calculation](issues/19-recover-from-interrupted-routing-and-opt-into-server-calculation.md) — [Calculation and recovery](../../../web/routing/README.md) support device consent and interruption detection with browser storage.
- [22 · Save and recover plugin objects](issues/22-save-and-recover-plugin-objects.md) — Saved objects and profiles require account and plugin authorization.
- [24 · Request directions from another plugin](issues/24-request-directions-from-another-plugin.md) — Directions opens Routing from the eligible Lornie search result via public place actions.
- [25 · Verify the responsive web beta](issues/25-verify-the-responsive-web-beta.md) — Local trial passes with a no-go for public beta and retained user data.
- [27 · Follow live foreground progress](issues/27-follow-live-foreground-progress.md) — Foreground journeys now pin the route and pause on unreliable fixes or affected graph updates.
- [28 · Present turn instructions and voice guidance](issues/28-present-turn-instructions-and-voice-guidance.md) — Guidance follows ordered turns with optional speech, recenter and cancellation.
- [29 · Reroute after sustained deviation](issues/29-reroute-after-sustained-deviation.md) — Rerouting requires three accurate off-route fixes spanning eight seconds or a verified withdrawal.
- [26 · Run shared workflows on native clients](issues/26-run-shared-workflows-on-native-clients.md) — Native development projects, parity fixtures and both Hermes bundles are available.
- [30 · Field-test native background guidance](issues/30-field-test-native-background-guidance.md) — Prepared the native guidance adapters and field protocol in native/README.md.
- [31 · Verify release parity and recovery](issues/31-verify-release-parity-and-recovery.md) — The isolated recovery rehearsal succeeded and the release decision is hold.
- [32 · Northeast trial](issues/32-northeast-trial.md) — Seven additional NParks records support separate northeast examples and a measurable PCN preference at the Serangoon fork. Gaps remain disconnected.
- [33 · Connected northeast](issues/33-connected-northeast.md) — A separate OSM graph connects Hougang, Sengkang and Punggol. [Overlap review](../../docs/research/connected.md) flags Serangoon cycling access for inspection.
- [34 · Review northeast cycling access](issues/34-access-review.md) — Tunnel crossings and a parallel footpath need on-site confirmation.
- [35 · Audit Singapore components](issues/35-network-audit.md) — [Coverage figure](../../docs/research/components.md) shows the twenty longest networks and remaining fragments.
- [36 · Replay Routing](issues/36-offline-routing.md) — Single-leg fallback now matches all 80 sampled reference scores and rejects disconnected trips.
- [37 · Trace the Sengkang gap](issues/37-sengkang.md) — An incident construction spur blocked two Punggol PC segments at their shared endpoint.
- [38 · Test the riverbank junction](issues/38-riverbank.md) — The [private trial](../../docs/prototype/README.md) connects 52.219 km while excluding the closed spur.
- [39 · National graph](issues/39-national-ingest.md) — The pinned OSM build keeps the largest connected network per mode.
- [40 · Arbitrary stops](issues/40-national-solver.md) — All 30 reference scores matched.
- [41 · Map planner](issues/41-point-planner.md) — Both clients offer map selection and search Directions.
- [42 · Delivery](issues/42-delivery.md) — The compressed graph takes 11,012,997 bytes.
- [43 · Prefer riding](issues/43-riding.md) — The Jurong East bicycle example drops from 7,636 m pushing to 796 m at the cost of a longer journey.
- [44 · Planner controls](issues/44-controls.md) — Both planner browser scenarios and 53 mapping browser tests passed.
- [45 · Unreachable stops](issues/45-endpoint-errors.md) — Local errors and validated server responses name the failed stop.
