# Routing and graph delivery, 16 December 2026

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

**Prototype local Dijkstra with lazy source partitions and bounded linear costs.** A short route used 45% of the complete payload and 42% of peak resident memory. Longer searches needed more partitions. Keep the graph version pinned, defer downloads until the planner is requested and show size and progress before initialization. Provide settings first. A missing required partition must fail visibly. Never substitute a clipped route or implicitly send endpoints to a server.

## What ran

| Candidate | Per-request behavior and constraint |
|---|---|
| Simple graph | Python heap Dijkstra, full adjacency or on-demand partitions with identical costs. Positive costs permit stopping at the first settled target. A worker with packed arrays is a follow-up experiment. |
| [pgRouting](https://access.crunchydata.com/documentation/pgrouting/latest/pgr_dijkstra.html) 3.6.1 | Directed arcs filtered and reweighted in SQL for each call. Useful independent server oracle. PostgreSQL 16.2 on private Unix socket, JIT off. 224–2,267 ms per query including edge selection and graph construction, excluding table import. No endpoint retention tested. |
| [GraphHopper](https://github.com/graphhopper/graphhopper/blob/master/docs/core/custom-models.md) | No installed JDK, engine or imported graph. Test custom models in flexible mode with a custom encoded attribute. Verify exact distance objective independently before relying on priority rules. |
| [Valhalla](https://valhalla.github.io/valhalla/api/turn-by-turn/api-reference/) | No binary or built tiles. Test dynamic costing with custom attributes and closure fixtures. Request options alone give no evidence of exact objective parity. |

The last two remain unmeasured, including access and performance. Prefer a common implementation on both execution paths if feasible. Server calculation remains per-device opt-in. These are research fixtures, with no public service.

Filter by direction, mode bit and closed ordered node pair before scoring. For distance d and signed weight times attribute z clipped to [−1,1], compare d × (1 − z/2) with d × 2^(-z). Multipliers span 0.5–1.5 and 0.5–2. Unknown and absent evidence encode as 0. Neutral weights minimize distance. Linear has the smaller worst penalty. No user preference calibration inferred.

[Known optima](routing/check.py) include a 100-unit walking arc with unknown attribute, a 55 + 65 marked detour and cycling-only cost 1. Both engines returned walking 100, cycling 1, unreachable reverse, walking 120 after closing the direct pair and 60 for either full positive model. Local negative extremes retain 100. In the partition fixture the preferred detour crosses out and back.

## Country-scale replay

[Cases](routing/cases.py) start at OSM node 1996650986. Walking Route Scores below are in metre-equivalent units, rounded. The last four columns are costs, not physical lengths. Positive weight rewards cycleway tags as a stress test. PCN remains unverified per [connectivity](connectivity.md).

| Target OSM node | Neutral | Linear +½ | Exp +½ | Linear −½ | Exp −½ |
|---|---:|---:|---:|---:|---:|
|1996659024|357.52|349.60|347.33|357.52|357.52|
|1553286458|11605.16|10388.25|10086.85|11755.10|11767.88|
|3731233826|8711.68|7835.83|7555.05|8912.43|9020.91|

Cycling from 1780030737 to 1780030735 initially took 13.42 m. A simulated directed closure changed the neutral optimum to 94.13 m on the same graph. Both local reroutes took 0.03 ms and neither increased the cumulative peak.

Exact local score equality in all 17 cases. pgRouting agreed within 1e-10 relative tolerance. Equal scores need not imply identical geometry. Both short-trip endpoints lie in strip 16. Restrict expansion to that strip and the neutral optimum becomes 370.67 m. The full 357.52 m optimum therefore leaves and re-enters. Each 0.05° longitude strip owns all outgoing arcs including cross-border arcs. Last two decimal digits of the encoded node ID identify the strip. Loading it whenever a node expands preserves Dijkstra's frontier.

National Singapore extract, both endpoints inside the 2016 geoBoundaries land mask. Counted 799,519 directed consecutive-node arcs across highway path, footway, pedestrian, steps and cycleway. No invented links. Approximate lengths use 111,100 m per degree rounded to centimetres. Exclude private, no and customers access. Approximate walking on all five classes and cycling on cycleway and path, filtering corresponding mode exclusions and yes/−1 direction tags. Generic oneway applies to cycling by default. **Unsuitable for navigation.** Reclaimed land, bridges, street links, conditional rules, crossings, barriers, live closures and local cycling permissions may be missing or wrong.

## Delivery and interruption

One [measured sequence](routing/measurements.txt) in fresh CPython 3.12.16 processes on Linux AMD EPYC 9354P, one logical CPU each and 256 MiB virtual address limit. The database ran separately without those limits. Linux ru_maxrss is cumulative peak KiB through each stage. Local read uses cached files, without HTTP latency. gzip level 6 on little-endian 22-byte arcs, 17,589,418 bytes inflated. No coordinates, spatial index, map, instructions or additional attribute packs.

| Stage | Complete KiB | Lazy KiB |
|---|---:|---:|
| Startup |13824|13824|
| First compressed read |18048|14848|
| First inflate |56320|23808|
| First adjacency index |234032|66664|
| Short search including second strip |234032|99112|
| Through all searches |234032|157864|

Complete transfer 4,288,866 bytes. All ten strips total 4,288,833. Short search loaded strips 16 and 17 (1,940,051 bytes), then the westbound request added 15 and 18 (3,306,826 cumulative). Cold first result took 942 vs 327 ms respectively. First westbound result took 320 vs 543 ms. Total sequence 3,545 vs 3,393 ms. No eviction. Worst case can touch all strips. This is directional evidence only, without network, concurrency, browser, WebAssembly, Android, iOS, physical low-memory devices or battery measurements. Set budgets after those trials.

Both deliveries survived the recovery test. Kill the child with SIGKILL after indexing the first file before completing initialization, restart with a pending marker, observe skipped initialization, then explicitly retry all cases. The marker clears on success. This checks process restart logic only. Map availability, storage durability, corruption, actual OS memory pressure and consent UI still need client tests. Report interruption without guessing why it occurred.

## Repeat

Use Linux with uv, taskset, prlimit and English psql connected to a disposable pgRouting-enabled database via PGHOST and PGDATABASE. Only temporary tables are created. Run from docs/research/routing with a fresh working directory. Two killed child notices are expected. The logs record stage, strip, byte or source count, peak KiB and cumulative milliseconds. Route lines give score in centimetre units and elapsed milliseconds. Set CPU to an allowed core if 0 is unavailable.

```sh
work=$(mktemp -d)
uv venv --python 3.12 "$work/env"
. "$work/env/bin/activate"
uv pip install osmium==4.4.0 shapely==2.2.0
curl -fsSL https://download.openstreetmap.fr/extracts/asia/singapore-latest.osm.pbf -o "$work/sg.osm.pbf"
curl -fsSL https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/SGP/ADM0/geoBoundaries-SGP-ADM0.geojson -o "$work/mask.json"
sha256sum "$work/sg.osm.pbf" "$work/mask.json"
python check.py "$work/sg.osm.pbf" "$work/mask.json" "$work"
bash run.sh "$work"
cat "$work/whole.log" "$work/parts.log"
```

SHA256 in that order. The rolling extract was last modified 9 Dec 2026 00:32:23 UTC. Preserve local inputs for exact replay. Changed data can invalidate specific optimum assertions.

```
298961635e343276cb84bd34733964829a5d879bf14f7c6d4511b5438134e89a
447c800d49a1470280adae2005c7fa2a5ebf6af020cb5999957ad597c24b0174
```

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via OSM France. [geoBoundaries SGP ADM0](https://www.geoboundaries.org/api/current/gbOpen/SGP/ADM0/) derived from Singapore Urban Redevelopment Authority subzones. Both listed under ODbL 1.0. Keep extracts and derived graphs local pending review of attribution, share-alike and upstream terms before distribution.
