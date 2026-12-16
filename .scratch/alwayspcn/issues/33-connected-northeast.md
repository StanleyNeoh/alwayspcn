# 33: Connect northeast walking and cycling paths

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 32

[Parent spec](../spec.md) · [Delivery plan](../map.md)

## Acceptance criteria

- [x] Evaluate OSM node connectivity, access, restrictions, grade and distribution rights. Keep planned or unverified links out.
- [x] Match NParks and URA evidence to eligible paths and retain uncertainty and lineage.
- [x] Support connected trips across Punggol, Sengkang and Hougang and measure both modes and PCN preferences. Verify via the proxy.
- [x] Record results and gate wider rollout.

## Comments

The owner requested the next milestone after the disconnected section trial. Preserve the existing services.

## Answer

[Research and replay](../../../docs/research/connected.md) document a connected 43.064 km network and four example journeys. [Launch and previews](../../../docs/prototype/README.md) use the separate operator-only service on port 3002. Routing uses OSM only. The offline comparison retains conflicting candidate IDs. Hold navigation and wider release for access, closure, rights and device checks.

Verified 25 pipeline tests, 44 normal web tests plus two connected publication tests, 53 browser regressions, the connected browser test and 17 native tests. Both TypeScript checks and both Hermes exports passed. Authenticated code-server proxy checks at 1280, 390 and 320 px verified the download and nine local calculations with no route POST. No physical device or field validation.
