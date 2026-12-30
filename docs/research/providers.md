# Singapore basemaps and place search

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

Evidence checked 16 December 2026 UTC. [Ticket 02](../../.scratch/alwayspcn/issues/02-compare-basemaps-and-place-search.md) covers a disposable evaluation. All search examples are public landmarks or synthetic text. Map and search data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

**Recommend a limited web evaluation with OSM standard raster and Photon.** Use only occasional, manually submitted queries. For sustained service, price independently hosted OSM-derived tiles and a Singapore Photon index. Compare against OneMap after developer approval. Defer production, offline packs and persistent provider content until the relevant rights, operating budget and quality checks below pass. No stack has been selected.

## What worked

One XYZ tile covered both test addresses. A single GET of [12/3229/2033](https://tile.openstreetmap.org/12/3229/2033.png) returned HTTP 200, image/png, 34,805 bytes and Cache-Control max-age 92404 with Age 19925. SHA-256 was `f0281a885a4b702785e655e0f30d8788afe55821a4628a407c88128bd99cd4fa`. Expect the artwork and cache lifetime to change.

Chromium 160.0.8195.19 rendered the cached 256 × 256 image and linked credit entirely inside a 320 × 340 viewport. Visual inspection showed Singapore, Kallang and HarbourFront. This checked browser display only. Native builds, map gestures and renderer integration remain untested.

[Photon status](https://photon.komoot.io/status) reported version 1.3.0, commit 69293f73 and import 6 December 2026. Counts are returned features capped at five. Reverse lookup used the first forward coordinate, so agreement measures consistency only.

| Submitted query | Forward results | Reverse result and consequence |
| --- | --- | --- |
| 1 Fullerton Square | 2, first The Fullerton Hotel. Same street number, different postcodes. | Postcode 049178, Downtown Core. No building name. |
| 18 Marina Gardens Drive | 5, first an unnamed address, also dining venues. Postcodes differed. | ATM at the same number and street, 018953. A nearby feature may be unrelated to the destination. |
| Orchard | 5, including Orchard on Paterson Road and multiple Orchard Road matches | No unique point to reverse. Show locality, type and street before selection. |
| zzqxneverpcn83927 | 0, valid empty feature collection | No point. Keep empty results distinct from provider errors. |

OneMap returned HTTP 401 for anonymous search of postal code 018956. No authenticated query or cross-provider accuracy comparison was possible. The public Nominatim endpoint returned HTTP 200 for a country-level Singapore probe only. **Exclude public Nominatim from the product recommendation.** Its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) requires deliberate developer choice and responsibility, identification, attribution, caching for bulk work and at most one request per second across the application. It bars autocomplete, systematic searches and generic integration via automated coding platforms.

## Repeat the observation

1. Review the linked policies before sending requests. Use a private temporary directory, a unique application identifier and no user locations. For a single interactive view, fetch once with `curl --fail -A 'AlwaysPCN/0.1 (Singapore provider evaluation)' -D headers.txt -o apcn-tile.png https://tile.openstreetmap.org/12/3229/2033.png`. Reuse the local response while fresh and revalidate by ETag when stale. Never put this in CI or prefetch surrounding tiles.
2. Open a local UTF-8 HTML file beside the cached image containing the fragment below. Inspect at 320 × 340 CSS pixels. Check the whole tile and linked credit are visible.
3. Following the [Photon API](https://github.com/komoot/photon/blob/master/docs/api-v1.md), manually submit each table row once to `https://photon.komoot.io/api/?bbox=103.59,1.16,104.10,1.48&lang=en&limit=5&q=URL_ENCODED_QUERY`. Leave at least two seconds between requests as in this run. The rough box includes foreign territory, so inspect countrycode too. All returned examples were SG.
4. For the two addresses read the first feature’s GeoJSON coordinates in longitude, latitude order. Submit each once to `https://photon.komoot.io/reverse/?lon=LON&lat=LAT&limit=1&lang=en`. Compare type, number, street and postcode. Retain aggregate findings only. For the OneMap access check the anonymous path was `https://www.onemap.gov.sg/api/common/elastic/search?searchVal=018956&returnGeom=Y&getAddrDetails=Y&pageNum=1`. Stop on authorization failure.

```html
<meta charset="utf-8">
<img src="apcn-tile.png" alt="Singapore"><br>
<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
```

## Compatibility and operating limits

| Candidate and role | Web and native display | Retention and redistribution | Cost and access |
| --- | --- | --- | --- |
| MapLibre [GL JS](https://maplibre.org/projects/gl-js/) and [Native](https://maplibre.org/projects/native/) | Browser and mobile renderers for Mapping. Validate native builds separately. | Preserve software notices. Tile, font, style and place rights require their own review. | Open source. No included geocoder or hosted map allowance. |
| [OSM standard raster](https://operations.osmfoundation.org/policies/tiles/) | Online interactive viewing. Send a valid browser Referer or stable identifying app User-Agent on native. Keep linked © OpenStreetMap contributors visible even with sheets open. | Honor caching headers, or keep for at least seven days if unreadable. No bulk download, offline packs or assumed right to relay the tile service. | No key or billed usage in this probe. Best effort, no guaranteed quota. Stop on blocking. |
| [Photon](https://github.com/komoot/photon#demo-server) forward and reverse | Show OSM credit with results on either platform. Only public examples in this trial. Assess query and coordinate disclosure before any user traffic. | Keep results transient. Review [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) attribution, derivative database share-alike and access obligations before retaining, combining or distributing an index. | No key or fee in trial. Demo permits very occasional searches only, no guaranteed availability. Self-host for sustained use. |
| [OneMap raster](https://www.onemap.gov.sg/docs/maps/) and search | Use required OneMap logo and attribution. [Site terms](https://www.onemap.gov.sg/legal/termsofuse.html) require registration and developer agreement for web apps. Hold native and mixed-source use pending agreement review. | No approval yet for caches, offline use, Saved Objects, derivatives or redistribution. Review termination and deletion rules. | Site currently free subject to change. API rates, quotas and commercial scope unverified. No credentials used. |
| [Google Places](https://developers.google.com/maps/documentation/places/web-service/policies) | Reject for this OSM map on both platforms. [Service terms §15](https://cloud.google.com/maps-platform/terms/maps-service-terms) forbid pairing with a non-Google map. Standalone display requires Google Maps and applicable third-party credits. | Place IDs can be stored. Delete cached coordinates within 30 days. No blanket storage or redistribution approval. | Billing and credentials required. [Text Search Pro](https://developers.google.com/maps/billing-and-pricing/pricing) lists 5,000 free monthly events then USD 32 per 1,000 in the first paid band. Fields affect SKU. No paid calls made. |

**Before a broader pilot**, repeat with independently verified residential blocks, postal codes, park entrances and multiple districts. Check that reverse labels never silently replace selected coordinates. Test native cache and identification behavior and attribution with panels open. Compare monthly tile transfer and generation, index memory, refresh and operations costs against a licensed hosted quote at expected volume. No traffic forecast or self-hosting estimate has been validated. If either provider fails, keep independently available Layers or search results usable and identify the unavailable source. Never silently send a query to a fallback.

## Guest style trial · 16 December 2026

The owner's request for less visual clutter prompted a trial of [OpenFreeMap](https://openfreemap.org/) on the local guest map. Its public instance supports custom web maps without a key or usage fee and offers no SLA. The [TileJSON](https://tiles.openfreemap.org/planet) supplies the current tile URL and credit requirements. Both in-house styles rendered Singapore in Chromium with OpenFreeMap, OpenMapTiles and OpenStreetMap attribution. Only Classic OSM uses the original raster endpoint. No Google tiles, offline packages or geocoder calls are involved. Retain the [gate](gate.md) hold on sustained traffic and reassess native support and retention separately.
