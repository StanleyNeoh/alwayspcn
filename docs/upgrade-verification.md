# Singapore planner verification

29–30 December 2026 · [Baseline audit and acceptance criteria](upgrade-audit.md) · [Product guide](product-guide.md) · [Release operations](network-operations.md)

## What changed after the audit

The everyday interface now starts with search and **Plan route**. The logo block and Saved panel are absent, and Plugins sits inside the menu. **From** and **To** accept place names, coordinates and taps. Route settings contain one cost multiplier per supported road type. Walking and cycling remain travel modes.

The [original weight editor](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src/components/panels/RouteWeightsEditor.tsx) and [routing defaults](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src/lib/routing.ts) set the scale and five common rates. Footpaths use a new 3.00× default, including cycling dismounts. Synthetic bridges and future projects have no routing class. Settings require a complete set of six valid multipliers. The planner ignores earlier preference formats.

[Desktop](upgrade/route-desktop.png) · [Phone input](upgrade/from-to-mobile.png) · [Phone results](upgrade/route-mobile.png) · [Phone penalties](upgrade/penalties-mobile.png)

## Network and coverage

The [starter with seven public inputs](../data/README.md) is reproducible via the allowlisted bundle command. Its release digest begins `2f98545dd6be` and its graph begins `34051e56dd61`. The Singapore graph was built from the 26 December BBBike extract. It contains 12,327.09 km of eligible walking links, 6,942.13 km of cycling itinerary links including dismounts, and 374.96 km with PCN evidence across the two modes. These lengths overlap. Each represented segment is counted once per applicable category regardless of direction.

The optional local [community map](https://pcncyclingsingapore.wordpress.com/) export had SHA-256 `eb28fa1274e348f3580fd7584c7cf1181f850bf33b28c5da4b5d0c43d4bb9030`. The coverage check matched every line’s class and geometry at seven decimal places, including repeated parts. It found no extra guide lines.

| Community folder | Reference lines | Matched in local index |
| --- | ---: | ---: |
| Park Connector Network | 449 | 449 |
| Cycling Path Network | 1,550 | 1,550 |
| Closures and Diversions | 217 | 217 |
| Mountain Bike Trails | 90 | 90 |
| Future Network | 265 | 265 |
| **Total** | **2,571** | **2,571** |

The public starter excludes the guide. In a separate proximity check, 44,987 of 46,005 connector samples (97.79%) and 52,230 of 53,578 cycling samples (97.48%) were within 15 m of an NParks, LTA or OSM connector or cycling line. Sampling used 10 m steps. This measures geographic overlap only. The starter has gaps, and neither source establishes whether an individual crossing or route is currently open.

### Road coverage against the original

The [July road file](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/data/roads.json) uses a rectangular Overpass query covering Singapore and parts of neighbouring countries. Of 650,072 samples along its 83,577 lines, 474,654 fell inside the OSM [Singapore boundary](https://www.openstreetmap.org/relation/536780). The BBBike city extract alone had a road within 15 m of 471,534 of the Singapore samples (99.34%). Its bounding box cut off roads around Tuas and Tekong.

After switching street display and search to the [OSM France country extract](https://download.openstreetmap.fr/extracts/asia/) and clipping at the country boundary, the 113,437 indexed road features covered 473,912 of those samples (99.84%). The remaining 742 observations may include changed alignments, removed streets or missing data. Search now indexes 5,799 locations in Singapore. This change does not extend the routing graph. A street visible at the edge of the map may lack a connection or permission.

Run `uv run --python 3.12 docs/research/routing/roads.py /path/to/alwayspcn/data/roads.json` after a refresh to compare with a local copy of the original. The script reads the matching boundary from the local raw country extract, projects the geometry to SVY21 and checks 10 m samples against the road index.

### Refresh and rollback

A second refresh retained unchanged inputs. In a separate directory, a deliberately misidentified guide returned exit code 1 and retained the working publication. Removing the guide restored the public release digest. Rolling back restored all 2,571 matches. An independent export of the public bundle matched the packaged files byte for byte.

## Route checks

The first choice from Gardens by the Bay to East Coast Park at the default cycling rates was **12.3 km, 53 min, 88% PCN**. The second was **11.3 km, 52 min, 71% PCN**. The first cost less under the default rates despite the extra distance. A browser test matched the choices and graph digest from the on-device worker, cached calculation after reopening with the graph endpoint offline and explicit server calculation. Only the final opt-in sent a trip by POST.

The comparison script exercises both travel modes, the defaults and six individual rate changes on three trips. It compares the complete serialized response for all 42 calculations. Run from the root with an unexpired release.

```sh
bun docs/research/routing/penalties.ts
# With the web service running separately
uv run docs/research/routing/browser.py http://127.0.0.1:3000/
```

The [independent graph check](../pipelines/national.md#check-a-published-graph) exercises five pairs of nodes, two modes and three sets of penalties. All 30 minimum costs agreed with SciPy. A rebuild from the same public BBBike input produced the same 601,612 vertices, 681,574 links, access flags and path classes as the packaged graph. The new builder omits redundant trial fields, so the graph digest changes on rebuild.

## Test record

The 30 December Linux checks use the application root and the current Singapore planner. Database checks use disposable PostgreSQL 15 and PostGIS 3.3 databases. The [CI workflow](../.github/workflows/web.yml) runs the public network tests, guest browser suites and native export. See [account tests](../web/accounts.md#checks) and [admin tests](../web/admin/README.md#isolated-browser-check) for optional database coverage.

| Area | Checks |
| --- | --- |
| Clean setup | Both frozen lockfiles install and both TypeScript checks pass. The starter supports device, cache and server calculations without local data or an account. |
| Web | 44 tests including the optional database case. Root assets, workers, session, map and graph endpoints work. Prefixed paths and retired endpoints return 404. |
| Browser | 32 mapping and 8 planner checks in Chromium cover touch, keyboard, small screens, sharing, provider failure, route edits, penalty storage and consent. A separate admin fixture checks publication recovery with a simulated scheduler. |
| Data | 52 pipeline tests including 34 public network and graph checks, plus 6 [offline research tests](research/README.md#historical-studies). The [restore drill](research/recovery.sh) verified account isolation, the restored snapshot and stale, expired and unavailable states. |
| Mobile | 15 native tests, foreground permission configuration and Android (2.17 MB) and iOS (2.16 MB) Hermes exports with a placeholder HTTPS origin. |
| Accessibility | Axe found no violations across home, layers, menu, route input, results and penalties at 320, 390 and 1366 px. No horizontal overflow was observed. These checks do not establish complete accessibility. |

## Remaining checks before rollout

The PostGIS bootstrap, viewer permissions and [Airflow backfill](../pipelines/README.md#check-airflow-without-reviewed-downloads) were checked locally with synthetic inputs. The account check used test credentials for callback and cancellation. The Docker services, full four-file replay and a real Google login were outside this run. Use an approved API origin, set the actual service paths in the daily job and monitor its first run. Keep the community export private unless its use is authorized for the target audience. Follow the [mobile test checklist](../native/README.md#singapore-verification) on physical devices, including map rendering, large text, memory, latency and permission changes. The local Expo prebuild reported a missing custom iOS icon. No signed APK, Android App Bundle or iOS binary was built. There is no live closure validation, field verification or national navigation.
