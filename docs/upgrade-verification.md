# Singapore planner verification

29 December 2026 · [Baseline audit and acceptance criteria](upgrade-audit.md) · [Product guide](product-guide.md) · [Release operations](network-operations.md)

## What changed after the audit

The everyday interface now starts with search and **Plan route**. The logo block and Saved panel are absent, and Plugins sits inside the menu. **From** and **To** accept place names, coordinates and taps. Route settings contain one cost multiplier per supported road type. Walking and cycling remain travel modes.

The [original weight editor](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src/components/panels/RouteWeightsEditor.tsx) and [routing defaults](https://github.com/StanleyNeoh/alwayspcn/blob/b217b2001398106e8bfd7ea5f8b84e4ee5414726/alwayspcn/src/lib/routing.ts) set the scale and five common rates. Footpaths use a new 3.00× default, including cycling dismounts. Synthetic bridges and future projects have no routing class. Valid matching settings under the former `alwayspcn_adv.weights` key are used on the same web origin when new settings are absent.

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

## Test record

| Area | Checks on Linux |
| --- | --- |
| Clean checkout | A Git archive without local data installed both frozen lockfiles, passed both TypeScript checks, and reproduced the device, cached and server trip using the starter. |
| Web | 60 tests passed in the default suite. Nine gated tests skipped there, including two national graph tests that passed separately with the current release. |
| Browser | 53 mapping checks and 8 Singapore planner checks passed in Chromium. The admin browser fixture also passed with a disposable PostgreSQL database. A proxy check reopened Kallang Bahru by segment link, selected it by tap, searched for Upper Paya Lebar Road with the overlay hidden and calculated via the worker under `/proxy/3000/`. |
| Accessibility | Keyboard, touch emulation and reduced motion were exercised. Axe reported zero violations for the sampled home, input and layers screens at 320 and 1366 px, and results and penalties at 320, 390 and 1366 px. A simulated WebGL failure exposed the recovery action. These checks do not establish complete accessibility. |
| Data | 62 Python tests passed with PostgreSQL 15 and PostGIS 3.3, including 29 portable network tests. Four historical replays skipped. The checked-in historical NParks and OSM digests differ from the newer downloads. Earlier replay inputs were left unchanged. |
| Mobile | 21 native tests and both TypeScript checks passed. Expo prebuild generated both platform projects with foreground location for Singapore. Hermes exported Android (2.24 MB) and iOS (2.23 MB) bundles with a placeholder HTTPS endpoint. |

## Remaining checks before rollout

Use an approved API origin, set the actual service paths in the daily job and monitor its first run. Keep the community export private unless its use is authorized for the target audience. Follow the [mobile test checklist](../native/README.md#singapore-verification) on physical devices, including map rendering, large text, memory, latency and permission changes. The local Expo prebuild reported a missing custom iOS icon. No signed APK, Android App Bundle or iOS binary was built. There is no live closure validation, field verification or national navigation.
