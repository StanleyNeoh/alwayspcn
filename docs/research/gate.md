# Research decision · 16 December 2026

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

**GO for the local web foundation. Start [06 · guest map](../../.scratch/alwayspcn/issues/06-prototype-the-guest-map-as-a-plugin.md) and pause for owner review before any further implementation.** The map can run independently of Routing, and a separately attributed PCN Layer can demonstrate the pipeline without asserting traversability. A working reference engine exists for experiments. **NO-GO for graph publication, public routing or sustained provider traffic.** None is needed to test the guest map.

These are reversible trials under the [handoff gates](../initial-plan/singapore-map-handoff.md#13-delivery-roadmap-and-gates) and [existing ADRs](../adr/). Keep Mapping replaceable, preserve upstream versions, serve publications independently of Airflow and keep server routing opt-in. No new architecture commitment.

## Evidence and acceptance targets

- **Mapping and search.** [Provider trials and compatibility matrix](providers.md) demonstrate one attributed tile and four Photon queries. Try MapLibre GL JS with standard OSM raster for manual web review. Use local fixtures in CI. At phone and desktop widths require visible linked credit even with panels open, a working substitute workspace and zero graph requests on startup. For 07 use occasional manual public landmark searches only. Preserve selected coordinates in both reverse examples, present ambiguous results for selection and distinguish empty from failure. Before broader use, check independently verified postcodes, blocks and entrances across districts, review location disclosure and obtain a sustainable hosting quote.
- **PCN overlay.** [Discovery replay](catalogue.md), [5,611 records](catalogue/inventory.tsv), [shortlist](catalogue/shortlist.tsv) and [sample](catalogue/sample.json) support NParks Tracks alone for 08–09 after review. On the pinned input account for all 2,765 connector features including 357 cycling prohibitions and 19 unknowns. Require provenance and attribution for every published version. A malformed refresh must leave the previous eligible version readable with Airflow stopped. Trial weekly checks and record actual changes before setting expiry.
- **Connectivity.** [Matching replay and correction](connectivity.md) leave 1,208 unmatched and 1,054 ambiguous parts at 5 m. Even the 2,497 unique candidates include 17 cycling conflicts with steps. Hold automatic enrichment. For 14, first document a permitted graph release path and independently verify a small corridor for both modes, including grade transitions and access. Require zero transfers at the disconnected Siglap overlap, zero invented links across the Alexandra gap and zero prohibited or closed movements. Withhold unresolved movements and leave unknown preferences neutral.
- **Routing.** [Engine comparison and commands](routing.md) support Dijkstra with bounded linear costs as a reference and pgRouting as an independent check. GraphHopper and Valhalla remain unmeasured. Repeat all 17 cases with identical eligibility and relative score error at most 1e-10. Require the 357.52 m optimum even when both endpoints are in one strip. Clipping gave 370.67 m. A cycleway stress test cannot validate Prefer PCN.

The coordinator independently replayed the pinned routing inputs. All 17 comparisons and both interruption checks passed. Complete versus lazy peak RSS was 234,076 versus 99,228 KiB through the short trip and 234,076 versus 157,980 KiB overall. First results took 789 versus 1,171 ms, reversing the [original timing order](routing/measurements.txt). Total times were 3,651 versus 5,370 ms. Memory savings repeated. Speed gains remain uncertain.

Before choosing an engine or delivery strategy, compare complete and lazy worker loads on a low-memory physical device against server results. Compare planner opening, delayed and explicit download. Record transferred bytes, peak memory through update, cold and warm p95 times and interruptions over repeated runs. On the same short fixture target at most half the full payload and 60% of full peak routing memory, based on the two Linux runs. Require zero automatic retries or unconsented server requests after interruption. Keep release budgets open until device measurements include geometry, indexes and the running map.

## Use rights and cost bounds

| Input | Server processing | Client display and distribution |
|---|---|---|
| [Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view) | Retain and transform covered data separately. Exclude personal and third-party material. | Distribute covered geometry with conspicuous dataset, source, access date and [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) link. Recheck each version. |
| [OSM raster](https://operations.osmfoundation.org/policies/tiles/) and [Photon demo](https://github.com/komoot/photon#demo-server) | No relay, bulk collection or persistent result store in this trial. | Interactive web only. Send browser Referer, honor cache headers, show linked OSM credit and keep search results transient. No offline packs. |
| OSM extracts, mask and derived graph | Internal benchmark only. Public route results can trigger derivative database obligations even when the server keeps the graph. | Withhold downloads until [ODbL §§4.3–4.6](https://opendatacommons.org/licenses/odbl/1-0/) notices, share-alike, machine-readable access and compatibility of every additional input are documented. Start with a single source. |

The recorded probes incurred no provider fees. For planning only, 1,000 full benchmark downloads transfer 4.29 GB versus 1.94 GB for repeated cold short trips. At an illustrative USD 0.10/GB these cost USD 0.43 and 0.19 in transfer alone. Add generation, storage, tiles, search hosting and operations before approving a budget. [Provider pricing and limits](providers.md) rule out Google Places on this map and leave OneMap pending agreement review.

After stock Mapping, PCN overlay and Routing, prioritize an optional rainfall Layer with station timestamps and missing readings. Hold haze pending cadence checks and Hawker Centres pending closure joins. [Catalogue gaps](catalogue.md#other-sources-and-limits) also preclude DataMall, Instagram and date-ideas use until access, rights and costs are verified.

## Punggol coverage review

16 December 2026, follow-up to 09. Extend the local **display only** trial to [NParks Park Connector Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view), October 2025, accessed 16 December 2026. Apply the Tracks rights and attribution conditions above under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). Retain the [reviewed digest](../../pipelines/loop.json) and original separately. Display the indicative lines and names with unknown permissions. No changes to routing eligibility.

The original API returned all 2,765 Tracks connector IDs. That check missed the coverage gap. To reproduce the comparison, use the [two reviewed files](../../pipelines/README.md), project each line part to EPSG:3414, divide it into equal intervals at most 5 m long and weight each midpoint by its interval length. Measure to the nearest Tracks geometry in each PARK_TYPE class.

| Loop label | Sampled km | More than 10 m from a connector | Of those, within 10 m of a Park track |
|---|---:|---:|---:|
| Punggol Park Connector | 4.901 | 2.092 | 1.514 |
| Punggol Waterway | 10.613 | 10.613 | 10.514 |
| All labels including overlaps | 335.429 | 177.479 | 148.862 |

These approximate lengths count overlaps. The distance threshold is diagnostic only. Proximity cannot establish a match, access, grade or continuity. Neither source guarantees present-day completeness. Preserve both geometries without snapping, filling gaps or promoting ordinary park paths.

Airflow 3.1.8 manual run `manual__2026-12-16T10:16:12.949104+00:00` published version `c041a0d83b7c77699d804b6be40c90aae19c6fa59b3e7528d8575f7bc24ccac3`. With Airflow stopped, the full Singapore API viewport returned exactly the expected ID set including 878 Loop lines, five labelled Punggol Park Connector. All Loop permissions were null. Chromium selected Loop 77979 near 1.384694, 103.878417 and preserved the Kallang Tracks inspection on desktop and mobile.

## Master Plan comparison

On 16 December 2026, reviewed the URA Master Plan 2025 [Park Connector Line](https://data.gov.sg/datasets/d_cebde179d5cd6b85be36d618c8fe3b85/view) and [Cycling Network](https://data.gov.sg/datasets/d_8fd4e04e7058ee19521d123caf28a855/view) GeoJSON under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). Extend the display trial under the same processing, attribution and distribution conditions as Tracks. Retain [both reviewed digests](../../pipelines/ura.json) and the separate inputs. No routing use.

Park Connector Line classifies 1,289 PCN, 264 RIR and 36 Rail Corridor records with no opening status. Cycling Network reports 739 EXISTING and 3,828 PLANNED lines. Using the Punggol midpoint method above, 276.1 of 444.4 sampled PCN km were farther than 10 m from both NParks inputs. About 418.7 km were farther than 10 m from either cycling category. These are indicative lengths with overlaps and possible duplicates. Never transfer cycling status to a nearby connector. The plan cannot verify current access or completeness.

[Reproduction](../../pipelines/README.md) with Airflow 3.1.8 run `manual__2026-12-16T10:44:27.170091+00:00` published version `6731923154e2aeaf9f7e0869a4e1b8509bc56dc426a9473cecc0c1c8a9e244aa`. The full Singapore API returned 9,799 records and matched every URA ID and category. The full viewport response was 2,659,385 bytes before compression. Hidden categories still cost bandwidth. The browser opened a previously uncovered [northwest example](../../web/pcn/README.md) with Airflow stopped.

## Revised decision for 14 · 16 December 2026

**GO for local engineering and integration trials on a single bounded Lornie section and synthetic fixtures.** This supersedes the earlier hold only for this scope. No public release, national coverage, automatic enrichment or claims of safe navigation. Retain the field, licensing, closure and device checks before expanding scope.

Use [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view), [reviewed digest and access date](../../pipelines/tracks.json), as the sole geometry and attribute input. The [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) permits the covered paths to be copied, transformed, served, cached on device and used to return routes. Link the dataset and current licence conspicuously with attribution and access date, including when cached. Exclude personal and third-party material. Imply no endorsement. No OSM data in the distributed graph or results.

[NParks describes the Lornie Road connector](https://pcn.nparks.gov.sg/explore-park-connectors/lornie-pc/). Track 15200 is a simple Cycle Track with explicit Y for both modes. Select zero-based vertices 9 through 18 inclusive in the original LineString, from 103.822176 E, 1.340493 N to 103.827931 E, 1.341192 N. Project each vertex to EPSG:3414 and sum adjacent distances for 656.10 m. Do not extend to approaches or connect other lines. The [notices page](https://pcn.nparks.gov.sg/notices/) had no Lornie text match on review. This is a limited check, never a guarantee of access.

Independent desktop comparison against [OpenStreetMap way 660615484](https://www.openstreetmap.org/way/660615484) in the Singapore extract SHA256 f786a63899e8a2edc3159c8bd452e688d490e92c2c7dae4781e2d291437d8cd5 found one continuous bidirectional cycleway with both foot and bicycle designated. No bridge, tunnel or layer transition on this way. Sample the selected NParks subline every metre in EPSG:3414. Maximum separation from that way was 7.21 m rounded up. No highway intersection with the subline among ways starting in 103.80–103.85 E, 1.32–1.36 N. This screen can miss long features. Only follow the source line, never infer a connection from proximity. The [Siglap and Alexandra checks](connectivity.md) still apply. Require negative fixtures for separate grades, disconnected ends and access exclusions. Field inspection, low-memory measurements and a reliable closure feed remain outstanding.

## Basemap trial on installed clients · 16 December 2026

Allow interactive Light and Dark vector basemaps in the native development build under the same trial limits as web. [OpenFreeMap](https://openfreemap.org/) explicitly offers its public service for apps. The [mobile guide](https://openfreemap.org/quick_start/) describes MapLibre integration. Keep linked credits visible for OpenFreeMap, © OpenMapTiles and © OpenStreetMap contributors. Verify rendering, readability and links on both platforms before release.

The [service terms](https://openfreemap.org/tos/) give no availability guarantee. Requests for viewed tiles may pass through Cloudflare and disclose the area viewed. No automated collection, offline tile downloads or proxying in this trial. Use fixture data in automated tests. This decision does not extend the standard OSM raster or Photon demo permissions to native clients. Recheck operator eligibility, terms and provider capacity before deployment.

## Northeast trial · 16 December 2026

**GO for local engineering tests on seven additional NParks Tracks records only.** Retain the Lornie geometry, licence, digest, attribution, expiry and private trial conditions above. No authorization for public launch, real-world navigation, nationwide or continuous loop routing. The [official evidence and dismount exclusions](northeast-sources.md) supersede general corridor descriptions. No assumed permission across missing sections. Current construction and closures remain unverified.

Run with the four [publication inputs](../../pipelines/README.md) and the same Singapore OSM extract as Lornie.

```sh
uv run docs/research/northeast.py Tracks.geojson Loop.geojson Connectors.geojson Cycling.geojson Singapore.osm.pbf
```

[Output](northeast.txt) for the review rectangle 103.87–103.93 E, 1.38–1.425 N. First six rows show feature count, total metres clipped to this rectangle, metres after dissolving exact overlaps, then metres outside a 10 m buffer of Tracks connector records. EPSG:3414. Of 28,585 distinct URA PCN metres, 26,434 were outside. The 42 indicative Riverine Loop records include overlaps and parallel alignments. Their length is not an itinerary length. URA cycling status belongs to the cycling records only. No status, access or geometry transfers by proximity. [OSM](https://www.openstreetmap.org/copyright) is an internal cross-check only. No derived OSM paths or IDs in the published graph.

The next seven rows give Tracks ID, metres, maximum distance of samples at most 1 m apart to nearby OSM ways supporting both modes without a tagged one-way restriction, comparison IDs and crossing flags. Inspect conflicting road, water, rail and structure tags separately. All seven are simple, continuous within their own record and report Y for both modes. Use the stated zero-based part order, preserving each part’s orientation and requiring identical end coordinates. Both directions are a desktop trial assumption. Missing tags, stale mapping, short gaps and the field conditions remain risks.

| Tracks | Review | Decision |
|---|---|---|
| 4341, 4338, 4831 | Punggol PC, maximum observed separation 5.71 m | Three separate sections. Leave the intervening gaps. |
| 273 | Sengkang Riverside Park | Park path only. Exclude water crossings, floating wetland and unreviewed branches. |
| 4408 | Punggol Promenade Nature Walk | Park path only. Stop before the construction conflict on 4405. |
| 4344, 4396 | Sungei Serangoon | Join only identical NParks vertices 64 and 74 on 4344 to the two ends of 4396. The intersecting [drain](https://www.openstreetmap.org/way/597543736) is a layer −1 culvert. No link to the drain. |

The two OSM branches [164418315](https://www.openstreetmap.org/way/164418315) and [243780645](https://www.openstreetmap.org/way/243780645) share both junctions and are both tagged as connectors. NParks classifies 4344 as Park Connector and 4396 as Park. Use the NParks classification exclusively for this scoring example. The comparison measures a dataset category, not observed signage or quality. A field visit must check both junctions and classifications. Exclude every unreviewed path, including the dismount locations, road approaches on 15035 and grade conflicts on 2048. No edges from URA, Loop or automatically inferred crossings.

## Connected northeast planning trial · 16 December 2026

**GO for a separate, operator-controlled research build using OSM only.** This supersedes the internal benchmark hold for this private experiment only. Retain the [distribution conditions](osm-trial-rights.md). Give the complete machine-readable derivative, version, download and linked credit on results. No public service, combined database, external navigation, national expansion or field clearance. Keep the earlier trial services intact.

Desktop probe of the same pinned BBBike extract found a continuous shared network from Hougang along the Serangoon paths through eastern Sengkang to Punggol. Take only whole ways within 103.869–103.927 E and 1.361–1.425 N explicitly supporting both foot and bicycle. Exclude unclear restrictions, unmarked road movements, barriers, dismount ways, wooden paths, boardwalks and construction. Retain through movement at a service or track terminus without taking that road. Omit residential and other road junctions lacking a marked crossing. Restrict bridges and tunnels to mapped grade and join at endpoints only. A bridge and tunnel can meet end to end, as at node 2511461186. On [bridge 687461000](https://www.openstreetmap.org/way/687461000) keep interior node 6444127778 separate from [ground path 301434693](https://www.openstreetmap.org/way/301434693). Do not connect over [construction way 952178524](https://www.openstreetmap.org/way/952178524). Use shared node identity only. Kelong and Adventure bridges lacked explicit access and Wave Bridge requires dismount. These exclusions are consistent with the [independent notice check](northeast-sources.md). No notice table guarantees live access. Both modes share one conservative network.

Use OSM connector evidence only. Unmarked connector status remains unknown. Keep source matching offline for assessment. Neither corridor descriptions nor proximity can authorize, join or promote a path. Block release pending field inspection of junctions, current closures, end-to-end rights and low-memory device checks.

## Singapore component review · 16 December 2026

**Keep the current private northeast planner and permit offline analysis of the wider extract. Hold wider routing service and navigation.** The [access review](connected.md#cycling-access-review--16-december-2026) distinguishes mapped grade separation and offset footpaths. The [notice table](https://pcn.nparks.gov.sg/notices/) and [riding guidance](https://pcn.nparks.gov.sg/sharing-the-pcn/sharingpcn/) supplied no Serangoon-specific clearance. Verify both tunnel portals and the parallel footpath on site. Leave the NParks and URA overlays independent.

The [inventory and Routing replay](components.md) show why widening the rectangle alone cannot produce connected islandwide trips. The same 43.064 km northeast component remains largest. Six duplicate pairs need review and thousands of components remain separate. Investigate the gap to western Sengkang first. Trace actual junctions, restrictions, path sides and grade before considering links. Preserve all source versions. Use field observations to resolve remaining access questions.

## Sengkang riverbank junction · 16 December 2026

**GO for one reversible, private planning experiment at OSM node 1754672451.** Keep the existing default publication, offline component baseline and [rights boundary](osm-trial-rights.md). Do not import third-party geometry, labels or access attributes. No field clearance, navigation or expanded public service.

The [park page](https://www.nparks.gov.sg/visit/parks/park-detail/sengkang-riverside-park) links the [NParks/PUB alternative track map](https://www.nparks.gov.sg/docs/default-source/activities-doc/srp-track-full-closure-%28updated-28-july-2026%29.pdf), SHA256 `211795fe6c9b9474809c1bc994a90011b8a19ebd97d3eb386669fe2a19677d59`. The map shows a closed curved spur east of an orange riverbank alternative continuing up to the expressway. Work began 16 May 2025. The expected completion of 31 December 2026 supersedes the older August estimate in OSM for review purposes. Neither date demonstrates reopening. The diagram is schematic and does not independently establish cycling permission.

The two OSM Punggol Park Connector ways [163788346](https://www.openstreetmap.org/way/163788346) and [534666096](https://www.openstreetmap.org/way/534666096) already have explicit walking and cycling access, share an actual endpoint and follow the bank. The [construction spur](https://www.openstreetmap.org/way/952178524) curves east from that endpoint. The earlier generic junction veto removed two eligible incident segments. Test restoring only those two original segments using the pinned extract. Exclude the spur and retain all other checks. Reject source drift and end the experimental review window by 31 December. Inspect on-site barriers, diversion changes and signs before any extension.

Independent inspection of the project snapshots near (103.8875484, 1.4005928) found NParks Tracks 136 (walking only) and 2048 (both modes) within 5 m, plus Loop 78398, 77780 and 77981. URA PCN 3983 lies about 10 m away. Reproduce by computing minimum feature distances to this point in SVY21 on the [pinned inputs](../../pipelines/README.md). Nearby paths and the planned overlay cannot identify the route through this junction.

## Arbitrary Singapore trips · 16 December 2026

**GO for private, planning-only evaluation of general walking and cycling networks.** The owner requested arbitrary endpoints. The [component audit](components.md) shows that restricting both modes to explicitly shared paths cannot support this. The [national benchmark](routing.md) supports a compact graph and weighted Dijkstra. Retain the [OSM rights boundary](osm-trial-rights.md), using only the pinned BBBike OSM extract and linked credit, licence and matching download. Keep NParks and URA independent. Test realistic endpoint distances and reject gaps, report snapped positions and avoid implied access links. Do not offer guidance. Require independent route checks, measured coverage, access review and live closure checks before any public use. No production credentials or new external services.

The [Singapore evaluation](singapore.md) passed independent cost comparisons and local and server checks. Keep this as a private planning trial through the current review window. Three of the sixteen sampled mode and pin combinations lacked a nearby eligible segment. No navigation or public launch clearance.
