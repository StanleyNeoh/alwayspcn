# Singapore Geospatial Platform — Product and Engineering Handoff

## 1. Mission and scope

Build a Singapore-first extensible mapping platform with a Google Maps-like interaction model. Its flagship differentiator is customizable pedestrian and cycling routing, particularly routes that favor park connectors. The platform also supports independent plugins for discovering food, activities, amenities, weather and haze.

The project is greenfield. Prioritize simplicity, maintainability, clear interfaces and reviewable code over speculative infrastructure. This document is the initial target specification, not a record of completed implementation.

### V1 scope
- Responsive web map with search, pan, zoom, location, layers and feature inspection.
- Dataset ingestion, cached transformations, dependency-driven refresh and administration.
- Walking and cycling route planning with configurable preferences.
- Live GPS navigation, route progress, turn instructions and rerouting, delivered incrementally.
- Native Android and iOS clients, following the responsive web foundation.
- Initial data-backed plugins selected after the research phase; routing is mandatory, with weather/haze and discovery plugins as candidates.
- Guest access to an administrator-configured stock plugin set; Google sign-in unlocks additional eligible plugins and synchronized workspace customization.

### Non-goals
- Global coverage, driving or public-transit routing in V1.
- A third-party plugin marketplace or arbitrary untrusted plugin execution.
- A centralized identity service for the wider product suite.
- Replicating Airflow's administrative interface.
- Guaranteed offline routing in the first release; design for it later.
- Scraping or storing third-party content contrary to provider terms.

## 2. Research gate — complete before committing to implementation

Produce a reproducible source inventory, feasibility report and small routing proof of concept. Do not assume that an API, dataset, license or coverage is available merely because it has been mentioned here.

### Source discovery
Investigate data.gov.sg, OneMap/SLA, OpenStreetMap, NParks, LTA DataMall, NEA/Meteorological Service Singapore, Google Places, Instagram's official APIs and other relevant public or licensed sources. Investigate the existing neighboring date-ideas application as a future first-party integration.

Write a repeatable catalogue discovery script. Discover the official catalogue interfaces and pagination mechanisms, enumerate all accessible catalogue records, deduplicate dataset IDs, and inspect metadata and representative samples. Include GeoJSON, KML, shapefiles, GeoPackage, coordinate-bearing CSV/JSON, REST endpoints and WMS/WFS/vector tile services where available. Do not limit discovery to filenames containing GeoJSON. Respect quotas, terms and authentication. Record inaccessible entries and failures; do not silently claim exhaustive coverage.

For each source/dataset record:
- Stable ID, title, publisher, canonical URL, endpoint and retrieval method.
- Format, schema, geometry types, CRS, geographic extent, sample size and coverage.
- Source update cadence, observed last update, proposed refresh interval and rate limits.
- License, attribution, caching/retention, redistribution and derivative-work restrictions.
- Authentication, cost, reliability, schema drift, missing values and known quality limitations.
- Candidate plugins, transformation requirements, integration effort and priority.

Research pedestrian paths, park connectors, cycling paths, crossings, bridges, underpasses, access restrictions, road classes, shelter, greenery, elevation, amenities, hawker centres, food venues, activities, weather, rainfall and air quality. Separate verified datasets from candidates and unavailable data.

Google and Instagram must be assessed separately for display, caching, attribution and combination with non-provider maps. Do not ingest reviews or social content into permanent storage unless explicitly permitted. Use live provider calls or omit features where necessary.

### Routing feasibility
Sample several representative Singapore routes, including disconnected paths, park connectors, road crossings, sheltered areas and multi-level infrastructure. Compare available network geometry with actual connectivity. Establish whether NParks geometry can enrich OSM edges reliably, and quantify unmatched segments. Investigate routing libraries and engines (including pgRouting, GraphHopper, Valhalla and a simple custom graph implementation); benchmark arbitrary per-request weights, correctness, memory and latency before selecting one.

### Required research deliverables
- Machine-readable source catalogue and human-readable findings.
- Reproducible discovery scripts and representative permitted samples.
- Licensing and provider compatibility matrix.
- Routing feasibility report and benchmark.
- Recommended initial plugin shortlist and architecture decisions.
- Explicit gaps, uncertainties and go/no-go criteria.

## 3. Architecture

Use separate deployment boundaries for the application and data orchestration. The application must serve published datasets even when Airflow is unavailable.

Proposed stack:
- Web: Next.js, TypeScript, Tailwind CSS, Framer Motion, MapLibre GL JS.
- Mobile: React Native, Expo and MapLibre Native; verify native module compatibility with development builds.
- Application API: platform-independent, versioned HTTP contracts; initially may live in the Next.js server if suitable.
- Data: PostgreSQL/PostGIS, S3-compatible object storage where justified.
- Orchestration: self-hosted Apache Airflow with Python ingestion/transformation tasks.
- Development: monorepo, shared TypeScript packages, containerized local environment, automated tests and CI.

MapLibre is a renderer, not a basemap or geocoder. Research legal tile providers, attribution, geocoding, reverse geocoding, cost and mobile/offline rights. Keep map-provider abstractions narrow until a second implementation is needed.

Suggested repository layout (adapt if simpler):
- apps/web
- apps/mobile
- packages/domain
- packages/api-client
- packages/plugin-contracts
- packages/routing
- packages/map-contracts
- pipelines (Airflow DAGs, source adapters, transformations)
- infrastructure
- docs
- tests

Avoid a separate microservice for every plugin. Extract services only when deployment, performance or language requirements justify them.

## 4. Domain model and boundaries

Map provider: basemap styles, tiles, rendering capabilities and attribution.
Source: adapter for an external provider; handles retrieval, authentication, pagination and source-specific errors.
Dataset: independently identified, validated and materialized data product.
Processor: deterministic transformation consuming one or more dataset versions.
Plugin: developer-authored functional module consuming declared datasets and optionally contributing UI and server functionality.
Layer: visual representation of plugin output; not synonymous with plugin.
Dataset version: immutable published artifact with lineage, schema and freshness metadata.

Sources do not own plugin behavior. Plugins should consume published datasets rather than call upstream APIs directly, except explicitly approved live-only integrations. Keep transport schemas separate from domain models. Normalize only where useful; do not force all source types into one universal schema.

## 5. Dataset DAG and orchestration

Support arbitrary-depth dependency graphs. Level 1 represents raw source retrieval, level 2 normalized data, level 3 merged/enriched data, and subsequent levels derived artifacts. Derive levels from graph topology; do not hardcode a maximum.

Example: OSM raw + NParks raw -> normalized networks -> spatial enrichment -> routable graph -> routing plugin. The same normalized park connectors can also feed a visual overlay.

Every dataset has a declarative definition with:
- ID, description, owner, schema version, dependencies.
- Source adapter or processor entrypoint.
- Schedule/freshness policy, retry policy and timeout.
- Storage format, validation rules, retention and license constraints.
- Publication strategy and downstream compatibility requirements.

Keep definitions in version control as the single source of truth. Generate or register Airflow DAGs/assets from them; verify the selected Airflow version supports the required asset-aware scheduling. Do not maintain a second manually synchronized dependency graph.

Scheduled ingestion checks upstream changes using ETags, source versions, hashes or canonicalized content as appropriate. Publish a change event only when relevant content changes. Rebuild affected descendants in dependency order; coalesce duplicate events and ensure idempotency. Multi-input processors must record the exact versions consumed. Detect cycles, missing dependencies and incompatible schemas before deployment.

Refresh policies are per dataset. Weekly park connector and OSM refreshes and frequent weather refreshes are examples, not verified provider cadences. Tune after research. Support manual refresh, retry and backfill.

Persist permitted raw and intermediate data, not just final products. Store large blobs in object storage and queryable spatial data in PostGIS. Use spatial indexes and appropriate geometry/CRS handling (WGS84 for interchange; evaluate SVY21 for local metric operations).

Publish validated versions atomically. Never replace the active dataset with a partial or failed build. Retain last-known-good versions according to policy; expose freshness and stale status. Garbage collect unreferenced artifacts safely. Do not emit secrets in logs.

## 6. Application API and map shell

Define typed contracts for basemap configuration, search/geocoding, dataset metadata, plugin availability, spatial queries, route requests/results, saved preferences and authentication. Use viewport/bounding-box queries, pagination, simplification or vector tiles for large layers rather than sending whole national datasets to clients. Validate inputs and enforce authorization server-side.

Map shell provides:
- Map viewport, zoom, location and search controls.
- Plugin launcher, layer visibility and ordering, legend and attribution.
- Feature selection and contextual details.
- Desktop side panels and mobile bottom sheets.
- Loading, empty, stale, unavailable and error states.
- Responsive layouts and keyboard accessibility.

Keep animation purposeful and respect reduced-motion settings. Prefer icons for familiar actions, with accessible labels and tooltips; use text where icons are ambiguous. Avoid permanent explanatory clutter.

## 7. Plugin system

Start with trusted, developer-authored modules registered in code. Each plugin declares ID, name, version, dataset dependencies, optional capabilities and supported platforms. Capabilities may include navigation tabs, standalone pages, layers, toolbar actions, panels, settings, feature inspectors, API handlers and computational services.

Separate shared domain logic from web/mobile presentation. A weather plugin may provide only an overlay; routing may provide a full workflow. Plugins should not manipulate unrelated plugin state or directly own the map renderer. The shell owns lifecycle, layer ordering, shared selection and panel placement. Validate dependencies and expose graceful degradation when unavailable. Do not implement dynamic third-party code loading or a visual plugin builder in V1.

### Plugin access and personalized workspaces

Distinguish registered plugins (trusted modules shipped by the platform), available plugins (permitted for the current identity and platform), enabled plugins (active in the current workspace), and visible layers (individual display choices). Operational health is separate from all four.

Guests receive an administrator-configured stock set. Park connector routing is the proposed initial guest plugin; weather may also be included. Guests may browse the catalogue of additional plugins, but activation outside their permitted set prompts sign-in. The exact guest set is configurable, not hardcoded. No paid tiers or marketplace are required.

Authenticated users can enable or disable eligible plugins and persist their enabled set, navigation order/pinned shortcuts, plugin preferences and layer visibility across devices. Start with stock defaults for new accounts; do not overwrite existing preferences when defaults change. Preserve compatible guest choices at sign-in where practical. On logout, restore the guest workspace and clear account-specific client state.

Plugins declare optional navigation entries, page routes, panels, actions, layers and settings through typed contracts. The shell renders these contributions using shared components and controls placement, ordering, accessibility and lifecycle. No direct mutation of shell navigation or arbitrary third-party code. Use stable namespaced contribution IDs and platform-specific presentation. A plugin need not contribute a tab or page. Mobile may place overflow entries in the plugin launcher.

Enforce availability on the server for plugin APIs, restricted datasets, tiles and other protected resources; hiding UI is not authorization. Validate saved configurations against current eligibility and platform support. Disabling or revoking a plugin removes its active contributions, closes invalid views and returns to the map if necessary, without deleting saved preferences or unrelated state. Handle missing datasets and unavailable plugins gracefully. Administrators manage guest defaults and global availability separately from individual user choices.

Acceptance: guests can use stock routing and browse the catalogue; restricted activation and direct API access are blocked until eligible; enabling a plugin adds only its declared contributions; disabling removes them; preferences survive sign-in on another device; logout restores guest defaults; changing guest defaults does not overwrite account customizations.

Initial candidates:
- Routing (required).
- Park connector/network overlay (useful for validating routing data).
- Weather and haze (subject to available geographic resolution).
- Food and amenities discovery.
- Activities/date ideas, including the neighboring application once an authorized API exists.

## 8. Routing specification

Build a traversable graph of nodes and directed edges. Edges carry geometry, length, allowed travel modes, access restrictions and multiple overlapping attributes (park connector, footpath, cycling path, road class, shelter, greenery, elevation, traffic exposure) where data supports them. Unknown attributes remain unknown, not false or zero by default.

Topology construction must account for intersections, crossings, grade separation, bridges, tunnels, one-way restrictions and disconnected components. Do not connect lines solely because they intersect geometrically. Spatial joins must use documented tolerances and confidence checks.

Hard constraints (legal access, travel mode, known closures) cannot be overridden by preference sliders. Soft preferences influence nonnegative generalized edge costs. A possible baseline is length multiplied by a bounded positive factor derived from normalized edge attributes and user preferences. Choose and document the actual formula, defaults and missing-data behavior after experiments. Avoid negative edge weights; use Dijkstra or an admissible A* heuristic as appropriate. Do not assume precomputed shortest-path accelerators remain valid under arbitrary weights.

Route request: origin, destination, travel mode, preference profile and optional waypoints. Snap endpoints to eligible network edges with distance limits; explain failure when no route exists. Return geometry, distance, estimated duration, instructions, graph version, relevant attribute summaries and warnings. Keep user-selected preferences consistent during rerouting.

Provide adjustable preference controls and sensible defaults, including a park-connector-favoring profile. Saved and shareable profiles are proposed extensions; saved profiles fit account persistence, public sharing can wait. Explain distance-versus-preference tradeoffs; do not promise a park-connector-only route when none exists.

Test against synthetic graphs with known optima and real Singapore fixtures. Verify prohibited edges are never selected, costs remain valid, disconnected routes fail gracefully, and increasing a preference has the intended effect on controlled examples.

## 9. Navigation and mobile

Support route planning and real-time navigation as product requirements. Separate routing computation, navigation state machine and platform services.

Navigation engine tracks route progress, map matches noisy GPS observations, detects sustained deviation, generates or consumes maneuver instructions, and requests reroutes. Avoid repeated reroutes caused by GPS jitter. Account for Singapore high-rise and underground environments, uncertain heading, lost GPS and poor connectivity.

Platform adapters provide location permissions, GPS, compass, background location and text-to-speech. Verify iOS/Android permission flows, background execution, battery impact and app-store policies. Native map rendering is not itself a navigation SDK.

Deliver incrementally: route planning -> foreground live progress -> turn instructions and voice -> automatic rerouting and background navigation. Offline maps/routing are later work unless research changes scope. The web client should support foreground location where available; do not promise reliable browser background navigation.

Use the same application API and shared schemas for web and mobile. Share pure business logic where practical, not necessarily UI components. Never store precise location histories by default. Explain permissions and minimize retention.

## 10. Authentication and external integration

Guest users can explore the base map and plan/navigate through the stock routing plugin. Require accounts for activating additional eligible plugins, persisting customized workspaces, cross-device synchronization and saved preferences/places. Start with Google sign-in; add Apple sign-in as needed for iOS release requirements. Verify current platform policies.

Use established authentication libraries, not custom cryptography. Web uses secure HttpOnly cookie sessions with CSRF protections as appropriate. Mobile uses authorization code with PKCE and secure token storage; validate issuer, audience and expiry, support revocation and logout. Use stable internal user IDs and provider identity mappings. Protect account linking against takeover. Separate administrator permissions from ordinary users.

Defer shared identity across the product suite. Do not couple the date-ideas service's user database to this application. Integrate it through a source adapter once its API is available; agree on stable IDs, location fields, pagination, freshness, attribution and deletion semantics. Its API does not currently exist as an integration pipeline; do not fabricate it.

## 11. Administration

Provide a protected, compact modern admin console:
- Dataset explorer: status, active version, last success, next refresh, freshness, size and license.
- Dependency/lineage graph and dataset detail.
- Spatial preview and schema/sample inspection where permitted.
- Plugin registry, dependency health, global availability and configurable guest stock plugin set.
- Authorized refresh/retry actions via Airflow integration, where useful.
- Links to Airflow DAGs, runs and logs; do not recreate its scheduler or job history UI.

Airflow may comprise multiple containers. Application, orchestration and storage have separate lifecycle concerns. Restrict Airflow access; never expose privileged credentials or administrative actions to public clients. Audit administrative changes.

## 12. Quality, security and operations

Set measurable latency, payload, freshness and availability targets after baseline benchmarks; do not invent performance claims. Use structured logs, health checks, metrics and alerts for failed ingestion, stale datasets and routing errors. Back up user data and critical registry metadata; test restoration. Separate development and production environments.

Tests: source adapter fixtures, transformation determinism, schema validation, DAG cycle detection, lineage, atomic publication, plugin lifecycle, API contracts, auth/authorization, routing correctness, web end-to-end flows and native device navigation tests. Include Airflow-down and upstream-failure scenarios, GPS permission denial, missing datasets and stale data.

Respect Singapore PDPA and provider terms; research applicable obligations before launch. Minimize collection of personal data, protect secrets, apply rate limiting and validate external content. Use least privilege and dependency scanning.

## 13. Delivery roadmap and gates

1. Research: catalogue discovery, licensing, basemap/geocoder evaluation, routing proof of concept. Gate: defensible source and engine choices.
2. Foundation: monorepo, responsive map shell, map provider, shared contracts, local deployment and CI. Gate: map and search work with attribution.
3. Data platform: Airflow, registry, storage, versioned pipelines, admin preview and failure isolation. Gate: upstream change triggers downstream rebuild; app survives Airflow outage.
4. Routing: graph construction, customizable costs, route API and UI. Gate: synthetic correctness and representative Singapore routes.
5. Plugin expansion: park connector overlay plus at least one materially different data plugin, then approved discovery plugins. Gate: shared plugin contracts proven without speculative SDK.
6. Accounts: guest access, Google sign-in, saved settings and synchronization. Gate: auth and access-control tests, guest catalogue gating, persisted plugin configuration and dynamic navigation.
7. Mobile/navigation: native clients, foreground GPS, instructions, rerouting, background operation. Gate: real-device field testing on Android and iOS.
8. Release hardening: performance, accessibility, privacy, attribution, deployment, backups and operational runbooks.

These are implementation milestones, not calendar estimates. Native navigation is in the intended product scope, but a web beta can ship earlier. Confirm release boundaries with the product owner.

## 14. Agent workflow and documentation

Use relevant installed Matt Pocock skills (including Grill with Docs where available), Frontend Design and Vercel web/design/composition skills. Inspect actual skill availability and instructions in the target environment; do not claim they were invoked here. Ask before installing dependencies or skills when required by environment policy.

Start by reading the repository and this handoff, then conduct research and challenge assumptions with the product owner. Produce a current PRD, domain glossary, architecture, data catalogue, implementation plan and acceptance tests. Keep decisions traceable but avoid contradictory historical instructions in active docs. Replace obsolete requirements; rely on version control for history. Keep a small explicit list of unresolved decisions.

Greenfield refactoring and destructive migrations of disposable development data are allowed when they simplify the design. This is not permission to delete production data, unrelated files, credentials or user-owned assets. Keep changes scoped and reviewable. Prefer small vertical slices, existing libraries and shared components over duplicate abstractions. Test each slice before expanding scope.

## 15. Open decisions and assumptions

- Basemap, geocoder, routing engine, exact source licenses and dataset coverage require research.
- Final initial non-routing plugin shortlist, whether weather joins the guest stock set, and refresh cadences are not yet agreed.
- Native navigation release sequencing, offline scope and performance targets need confirmation.
- Proposed repository layout, API shape, storage choices and cost formula are recommendations, not immutable requirements.
- Google sign-in is prioritized; Apple requirements must be verified.
- Existing date-ideas API integration is dependent on that service's development.
- No external dataset audit, engine benchmark or skill verification has been performed in preparing this handoff.

The receiving agent should resolve these questions with evidence, not silently turn assumptions into requirements.

## 16. UI reference revision

Use [UI and navigation specification V3](navigation-and-ui-spec.md) and its three new reference boards. Web and mobile must expose the same eligible plugin workflows with platform-appropriate presentation; see the navigation state matrix and mockup discrepancy notes. Earlier mockups are superseded.
