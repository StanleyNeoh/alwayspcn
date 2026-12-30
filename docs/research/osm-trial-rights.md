# OSM routing trial rights · 16 December 2026

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

**Recommend a separate, opt-in local trial under the operator’s control.** Keep the [existing NParks trials](gate.md) separate. Hold public downloads, public route services and navigation claims. A private URL alone says nothing about whether recipients are under the operator’s control. [ODbL 1.0 §§1, 3.1 and 4.5(c)](https://opendatacommons.org/licenses/odbl/1-0/) permit copying and adaptation and exempt internal organisational use from public share-alike obligations.

## Input boundary

Use only the [BBBike Singapore PBF](https://download.bbbike.org/osm/bbbike/Singapore/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [connectivity replay](connectivity.md#reproduction) records the 16 December download with SHA256 `f786a63899e8a2edc3159c8bd452e688d490e92c2c7dae4781e2d291437d8cd5`. Verify the actual bytes before reuse. Review a changed digest as a new input. Record source, access date, digest and transformation version with each build.

Keep NParks and URA cross-checks in separate internal reports under the [existing source conditions](gate.md). No imported geometry, matching tables, permissions, connector labels, exclusions or scoring inputs from those reports in the OSM graph. Escalate discrepancies for independent review. [Section 4.4(d)](https://opendatacommons.org/licenses/odbl/1-0/) bars incompatible additions. This trial makes no finding on combined licence compatibility. Graph caching grants no rights to cache [basemap tiles](https://operations.osmfoundation.org/policies/tiles/) offline.

## Delivery checks

Treat the transformed graph conservatively as a Derivative Database. Exercise the following release conditions locally before considering external access.

- **Graph GET and device cache.** Serve the entire versioned machine-readable graph free under [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Preserve upstream notices. Embed both linked credits below in the graph and relevant documentation. Keep them with offline copies. Test the downloaded file independently of the app. Avoid extra reuse restrictions or copy protection. See [§§4.2, 4.4, 4.6 and 4.7](https://opendatacommons.org/licenses/odbl/1-0/).
- **Routes on device or server.** Public use of a Produced Work from a derivative triggers share-alike and access obligations for the underlying derivative even without a graph transfer. Choose the full database option in [§§4.3–4.6](https://opendatacommons.org/licenses/odbl/1-0/). Include a discoverable graph GET link with route responses and results. Verify the download matches the version used, including after refresh. Retain access for results still served from cache. A link to the upstream PBF alone omits the transformations.
- **Credit.** Show “Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)” legibly beside results, including offline and with a different basemap. Include the same notice in engine documentation and API metadata. The [OSMF attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Routing_engines) cover both engine and application. Individual instructions need no separate repeated credit unless they form a derivative database.

These are proposed engineering checks. Reassess actual recipients, inputs, archived version access and distribution terms before widening the trial.
