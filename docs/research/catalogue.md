# Singapore Discovery Catalogue · 16 December 2026 UTC

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

Start with [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view) for the PCN Layer. **357 of 2,765 connector features explicitly prohibit cycling and 19 lack a cycling value.** Only 2,389 say yes. Check each mode independently and treat unknowns as unresolved. Connectivity and grade separation still need ticket 03.

[Search the inventory](catalogue/inventory.tsv) by publisher, ID, title or format. [Shortlist](catalogue/shortlist.tsv) adds evidence, geometry, gaps, effort and possible refresh intervals. Confidence describes the observed schema or documentation, never network completeness. Rows outside the shortlist are Discovered with unknown suitability, schema, cadence and rights pending evaluation. No record creates an Operational Dataset or schedules work.

## Reproduce discovery

Run from the repository root with Bash, curl 8.5 and jq 1.7.

```bash
cd docs/research/catalogue
bash test.sh
bash discover.sh > run.json
jq 'del(.records)' run.json
jq -r '(.records[0]|keys_unsorted), (.records[]|[.[]])|@tsv' run.json > run.tsv
grep -iE 'connector|track|cycling|rainfall' run.tsv
```

The [listing](https://guide.data.gov.sg/developer-guide/dataset-apis/list-all-datasets) uses one-based page numbers. All 562 pages returned HTTP 200. The 5,611 distinct IDs matched the advertised total with zero duplicates. Format counts were 4,986 CSV, 571 GEOJSON, 30 XLSX, 22 API and two PDF. This measures one traversal without snapshot isolation. A repeated ID keeps its first record and marks the run partial. Inspect failures before comparing runs. If page one fails the remaining extent is unknown. Re-run after quota recovery. Fixtures cover mixed formats, duplication, inaccessible entries, malformed pages and HTTP failures.

Listing formats did not include KML, shapefile, GeoPackage, WMS, WFS or vector tiles. These remain unverified elsewhere, including inside downloads. File titles cannot identify every spatial source. For example [hawker closure metadata](https://api-production.data.gov.sg/v2/public/api/datasets/d_bda4baa634dd1cc7a6c7cad5f19e2d68/metadata) exposes coordinate columns in CSV. Only shortlisted records received deeper checks. Other providers below were reviewed individually, without a verified comparable open listing.

## Live evidence

For each file ID use GET https://api-production.data.gov.sg/v2/public/api/datasets/{id}/metadata and the [download workflow](https://guide.data.gov.sg/developer-guide/dataset-apis/download-dataset). GET https://api-open.data.gov.sg/v1/public/api/datasets/{id}/poll-download returned temporary URLs for sampled files. Download separately without forwarding credentials. For APIs GET the shortlist URL. Listing was anonymous. Initial anonymous download and weather probes hit code 24 rate limits. Keyed probes succeeded. CSV polling initially yielded no usable blob and subsequently returned a table download link. Only schema was inspected there.

[Free quotas](https://guide.data.gov.sg/developer-guide/api-overview/api-rate-limits) per ten seconds for anonymous, development and production access respectively are 2/4/10 downloads, 4/8/20 datastore searches and 6/12/30 real-time calls. Listing quota unspecified. The scan capped listing at three per second. Keep credentials server-side. Last updates are in the inventory and do not establish cadence. No longitudinal uptime or schema stability evidence yet.

- NParks Tracks updated 30 October. SHA256 `2df9d9170d716ceefc2e82aa8889a21a27a3a086996bf330a6ab6b21cb1f0627`. Count with `jq '[.features[].properties|select(.PARK_TYPE=="Park Connector")|.ALLOW_CYCLING]|group_by(.)|map([.[0],length])' tracks.geojson`. Across parks and connectors there were 12,289 LineStrings and 3,136 MultiLineStrings. Preserve parts and source identity. [Coastal PC excerpt](catalogue/sample.json) retains the first two positions of the first connector LineString. [Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view) names can enrich matched lines. [URA planning alignments](https://data.gov.sg/datasets/d_cebde179d5cd6b85be36d618c8fe3b85/view) cannot establish open access.
- LTA Cycling Path Network and NEA Hawker Centres returned 8,523 and 129 features respectively. First geometries and selected fields are in the shortlist. Singapore GeoJSON samples have longitude then latitude consistent with WGS84. Preserve LTA separately for matching. Filter hawker status and validate closure joins before claiming availability. No rights assumed to linked photos.
- Prefer rainfall for a second Layer. [Five-minute readings](https://data.gov.sg/datasets/d_6580738cdd7db79374ed3152159fbd69/view) at 11:35 SGT exposed 90 station definitions. Join readings by station ID and surface missing observations. [PSI](https://data.gov.sg/datasets/d_fe37906a0182569d891506e815e819b7/view) at 11:00 SGT exposed five region labels. Display the reporting window and avoid inferring street exposure. Counts measure metadata coverage. PSI cadence needs confirmation.

Contains information from the named data.gov.sg datasets and catalogue accessed 16 December 2026 via the linked pages and listing, available under the [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence). Under the [portal terms](https://data.gov.sg/privacy-and-terms), retain, display, transform and redistribute covered data commercially with dataset, source, date and licence attribution. Preserve notices, exclude personal and third-party material and imply no endorsement. Check each dataset before release.

## Other sources and limits

- [Singapore PBF](https://download.bbbike.org/osm/bbbike/Singapore/Singapore.osm.pbf) retrieved by coordinator via curl -fsS on 16 December, modified 12 December, SHA256 `f786a63899e8a2edc3159c8bd452e688d490e92c2c7dae4781e2d291437d8cd5`. Free snapshot. Quota and cadence unknown. Inspect highway, foot, bicycle, crossing, layer, bridge, tunnel, covered, natural and amenity tags for road classes, crossings, underpasses, shelter, greenery, toilets, drinking water and racks. Elevation and coverage unverified. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL. Retention and transformation possible with attribution and share-alike obligations for public derivative databases. Resolve combined graph licensing before distribution.
- [OneMap/SLA](https://www.onemap.gov.sg/apidocs/) requires authenticated search. See [provider trials](providers.md) for tiles and search. [LTA DataMall](https://datamall.lta.gov.sg/content/datamall/en.html) advertises live buses with an account key. Evaluate stop joins and arrivals separately. No DataMall account test. No independent MSS feed verified beyond NEA weather.
- [Google Places](https://developers.google.com/maps/documentation/places/web-service/policies) requires Google map display for mapped results and attribution. Storage restricted with a place ID exception. Reject as a reusable venue database. [Usage pricing](https://developers.google.com/maps/billing-and-pricing/pricing) depends on SKU and volume. [Instagram Login](https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/) offers authorized account access. No verified citywide geosearch or republication grant. Reject social harvesting. Neighboring date-ideas integration lacks a verified contract.

For untested interfaces, costs, quotas, update intervals, credit, caching, derivation and redistribution remain unresolved unless specified above. Hold display and reuse until verified.
