# Which park connectors exist or are planned?

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

Reviewed 16 December 2026. **Use NParks Tracks for mapped PCN paths. Show URA alignments without a match as unverified.** Reserve a planned filter for sections supported by explicit, dated project evidence. A gap between two maps can also reflect differences in coverage, alignment or publication dates.

## What the islandwide sources support

| Source | Defensible filter or interpretation | Limit |
| --- | --- | --- |
| [URA SPACE](https://eservice.ura.gov.sg/maps/?service=TNC) under Control Plans → Parks, Waterbodies and Public Spaces | The plan includes existing and proposed features. Its Park Connector legend identifies the feature type. | These non-statutory control plans can change. URA describes alignments as indicative. |
| [URA Master Plan 2025 SDCP Park Connector Line](https://data.gov.sg/datasets/d_cebde179d5cd6b85be36d618c8fe3b85/view) | Use the December 2025 plan as a corridor overlay. The preview shows `CLASSIFCTN = 'PCN'`. | The published schema lacks an opening or construction status. The June 2026 catalogue update does not date construction. |
| [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view) | Select `PARK_TYPE = 'Park Connector'` for mapped tracks. Keep `PARK` for the name and `TYPE` for the path type. Check the relevant `ALLOW_*` field separately for each Travel Mode. | NParks cautions that locations are indicative. The [Coastal PC sample](catalogue/sample.json) illustrates a PCN footpath with walking allowed and cycling prohibited. Missing permission is unresolved. |
| [NParks Park Connector Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view) | Filter by `PCN_LOOP` for particular recreational loops. | NParks describes indicative loop segments. Absence from a loop says nothing about planned status. |
| [LTA DataMall, Cycling Path](https://datamall.lta.gov.sg/content/datamall/en/static-data.html) | Use for complementary cycling infrastructure. | LTA explicitly excludes park connectors. A spatial match alone cannot establish PCN membership. |

## Checks for individual sections

- **Opened.** [NParks’ 2025/26 annual report](https://www.nparks.gov.sg/portals/annualreport/chapters/transforming-singapore-into-a-city-in-nature/) dates the Yishun Avenue 1 Park Connector opening across Yishun Dam to 8 February 2026. A December 2025 plan alone cannot answer whether that crossing subsequently opened.
- **Planned at time of publication.** The [HDB Bukit Merah Town Design Guide, page 27](https://www.hdb.gov.sg/-/media/about-us/our-role/plan-and-design-towns/town-design-guides/Bukit-Merah-Town-Design-Guide.pdf#page=27) distinguishes existing and future park connectors. The [Punggol guide, page 19](https://www.hdb.gov.sg/-/media/about-us/our-role/plan-and-design-towns/town-design-guides/Punggol-Town-Design-Guide.pdf#page=19) combines existing and under-construction segments in one symbol. Read each legend independently and check for later openings before assigning status.
- **Under construction at time of publication.** [URA’s June 2025 project update, paragraph 8](https://www.ura.gov.sg/-/media/Corporate/Media-Room/2025/Jun/pr25-32h.pdf#page=3) described work on the Bishan-to-City Links Phase 2 bridge over the PIE along the Kallang corridor. The projected second-half 2027 completion is a review date. It cannot establish an opening or describe the whole Kallang Park Connector.
- **Existing with restrictions.** [NParks lists Bedok Park Connector](https://pcn.nparks.gov.sg/explore-park-connectors/bedok-pc/) while its [notices](https://pcn.nparks.gov.sg/notices/) identify separate closures through 31 December 2026. The [Laguna88 diversion map](https://pcn.nparks.gov.sg/files/7_Feb_2024_Bedok_PC_Closure_Notice_____Compatibility_Mode.pdf) distinguishes open, closed and alternative paths. Check the affected extent and recheck expiry before assuming access.

## Applying the evidence

Compare lengths in a projected coordinate system. Split partially matched lines at coverage transitions. Inspect parallel paths, crossings and offset centre lines before accepting a match. Report both the share of URA length near NParks and the share of NParks length near URA. They answer different questions. Count each covered interval once per source even when several nearby tracks match it.

Keep unmatched NParks tracks visible. Keep URA-only lines out of the Routing Graph pending independent path and access evidence. Use the [NParks directory](https://pcn.nparks.gov.sg/the-pcn-experience/glossary/) to check names, then record section endpoints, evidence URL, observation date, status and review date for each reviewed exception. Preserve the input Dataset Versions and store Local Corrections separately under [ADR 0006](../adr/0006-preserve-upstream-data.md).

## Overlap experiment and display decision

[Full results](pcn-overlap.txt) from [the replay script](pcn-overlap.py) cover the four [published inputs](../../pipelines/README.md) plus the [LTA and Town Council cycling paths](https://data.gov.sg/datasets/d_8f468b25193f64be8a16fa7d8f60f553/view) for comparison only. The latter are symbolic alignments. The DataMall exclusion above concerns its own product.

After downloading the pinned inputs as in the publication guide, run from the repository root. A changed file fails its SHA-256 check.

```sh
LTA_FILE="$(dirname "$TRACKS_FILE")/lta.geojson"
url=$(curl -fsS https://api-open.data.gov.sg/v1/public/api/datasets/d_8f468b25193f64be8a16fa7d8f60f553/poll-download | jq -er '.data.url')
curl -fsSL "$url" -o "$LTA_FILE"
uv run --python 3.12 docs/research/pcn-overlap.py "$TRACKS_FILE" "$LOOP_FILE" "$URA_CONNECTORS_FILE" "$URA_CYCLING_FILE" "$LTA_FILE"
```

Normalize coordinate order for exact comparisons. Count repeated whole features separately from repeated line parts. In EPSG:3414, compare summed lengths with a dissolved union per category. Divide each original part into equal intervals up to 5 m long and weight each midpoint by interval length. A midpoint contributes at most once per reference group. Totals still include repeated input sections. Distances ignore direction, elevation and intervening barriers.

| Sample → reference | Within 5 m | Within 10 m | Within 20 m |
|---|---:|---:|---:|
| URA PCN → either NParks input | 122.2 km | 168.3 km | 196.2 km |
| URA PCN → either cycling status | 22.2 km | 25.7 km | 33.8 km |
| Tracks → Loop | 159.3 km | 171.6 km | 177.7 km |
| Loop → Tracks | 146.4 km | 158.0 km | 168.8 km |
| Planned cycling → LTA | 157.1 km | 196.1 km | 210.0 km |

At 10 m only 5.8% of 444.425 sampled URA PCN km approach either cycling status. Of 1,503 PCN parts, 123 have at least 90% coverage by those lines and 451 have some but less than 90%. Even identical geography can carry different meanings. Shared parts include 282 distinct Tracks/Loop geometries and 12 Tracks geometries with differing cycling values within Tracks. Never transfer permissions, discard an entire feature on a partial match or infer planned status by subtraction.

### Transformations used in the prototype

- Keep immutable original files. Before clipping or simplification group URA whole features by normalized geometry in source coordinates. Partition connector classes separately. Preserve the smallest ID as representative and retain every contributing OBJECTID. One cycling geometry of 226.14 m has both statuses, IDs 36366 and 36367. Give it a separate conflict group.
- Collapse 104 redundant URA records within classes and combine the conflicting pair. Display 9,694 features from 9,799 rows. Independent API replay recovered all 1,589 URA connector dataset IDs and 4,567 cycling IDs exactly once. This count still includes overlapping features. Airflow run `manual__2026-12-16T10:52:10.159652+00:00` published `cb6a3d7b1ff5ccefde7365e84769e976167e1472401522f41967119bbb729ac2` after materializing the match groups once. An earlier slow trial was cancelled before publication.
- Before section review, **Existing** used NParks mapped Tracks as an inventory proxy plus URA cycling lines explicitly marked existing. **Planned** covers only URA planned cycling. **Unverified** includes the indicative Loop, PCN, Round Island Route and Rail Corridor groups. **Conflicting** isolates the disputed URA cycling alignment. Group choices are reversible display presets. Unknown, closed and planned are distinct concepts.
- [NParks dates the Punggol connector opening to 2010](https://pcn.nparks.gov.sg/explore-park-connectors/punggol-pc/) and describes a 6.1 km corridor. The Loop name covers 4.901 sampled km. Neither name nor length establishes the exact extent of the discrepancy. The section review below includes the five named Loop records. The difference in length remains unresolved. A defensible PCN-only status view needs reviewed section extents for both announcements and later changes.
- For near matches, first test candidate intervals against local direction, continuous shared length, endpoints and grade. Split only at reviewed boundaries, associate each interval with all supporting source versions and compare against independently reviewed parallel, crossing and partial-overlap cases. Keep ambiguous lines separate. No proximity threshold is approved for merging or routing.

## Section review

16 December 2026. The [review file](../../pipelines/sections.json) identifies original OBJECTIDs within pinned inputs. These are local interpretations of corridor status. The announcements do not certify individual line coordinates. The two PCN-only filters isolate the eight reviewed records. The broader status presets include them alongside the earlier inventory and cycling categories. Unverified excludes the eight records.

| Status | Section and evidence | Matching rationale and boundary |
|---|---|---|
| Existing PCN | [Punggol](https://pcn.nparks.gov.sg/explore-park-connectors/punggol-pc/) | Five Loop records explicitly named Punggol Park Connector. IDs 77980, 77956, 78343 and 77979 follow the southern reach from Gerald Drive toward Anchorvale. ID 78516 follows the northern reach toward Punggol Promenade. The 2010 opening describes this corridor. Exclude adjacent Punggol Waterway and promenade routes. Do not interpolate between these reaches. |
| Existing PCN | [Yishun Avenue 1](https://www.nparks.gov.sg/portals/annualreport/chapters/transforming-singapore-into-a-city-in-nature/) | URA PCN 3904 follows the dam between 103.86380 E, 1.42207 N and 103.85709 E, 1.42518 N. Apply the 8 February 2026 opening to this indicative crossing only. Keep the parallel RIR 4011 and approaches separate. |
| Planned PCN | [Bishan-to-City Links Phase 2](https://www.ura.gov.sg/land-planning/shaping-our-city/identity-corridors/kallang-river/) and [construction update, paragraph 8](https://www.ura.gov.sg/-/media/Corporate/Media-Room/2025/Jun/pr25-32h.pdf#page=3) | URA PCN 4846 and 4158 represent the crossing corridor at Kallang River from 1.32897 N to 1.33053 N near 103.8635 E. Only these two indicative segments are included. They do not describe the full bridge or its ramps. The 2027 target does not trigger an automatic status change. |

Checked the relative locations of Yishun Avenue 1 and the PIE against local [OpenStreetMap](https://www.openstreetmap.org/copyright) reference data. No OSM coordinates were copied or used for snapping. Only original URA and NParks geometry is displayed. Treat nearby tracks as separate observations. In particular the reviewed Punggol 77980 overlaps Tracks 15424. A review never grants permission, changes a closure or supplies a routing edge. Recheck announcements before each source refresh or earlier on receiving new evidence. Bedok diversions still need separate time-bounded access records.

Airflow 3.1.8 run `manual__2026-12-16T10:58:39.156154+00:00` published `4390dd8c93faae95906a882f1029559961e2b4d995c9045b1d065d540e121dd6`. With the scheduler stopped, Chromium through the authenticated proxy opened each inspector and returned the expected official evidence URL at 320, 1280 and 390 pixels respectively. [Replay instructions](../../web/pcn/README.md).
