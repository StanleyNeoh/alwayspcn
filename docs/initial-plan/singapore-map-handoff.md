# Singapore Geospatial Platform — Product and Engineering Handoff

> Initial proposal. Use the [project documentation](../README.md) for current features, setup and verification.

## 1. Mission and scope

Build AlwaysPCN as a highly customizable everyday map for Singapore. Future plugins could show bus routes and arrival times, toilets, water points and food locations. Bus information is distinct from public-transit journey planning. Its flagship differentiator is customizable pedestrian and cycling routing, particularly routes that favor park connectors. The platform also supports independent plugins for discovering food, activities, amenities, weather and haze.

The project is greenfield. Prioritize simplicity, maintainability, clear interfaces and reviewable code over speculative infrastructure. This document is the initial target specification, not a record of completed implementation.

### First public web beta

Ship responsive web before native clients and live navigation. Include map exploration, search, walking and cycling route planning, adjustable preferences, a PCN overlay and the admin workflows needed to operate them. Connectivity is needed for uncached data and server calculation. Allow on-device calculation without connectivity when sufficient compatible data is cached and permitted for use. When connectivity drops, keep a loaded route usable where practical and explain unavailable actions.

Prefer open-source software and public datasets. Document expected costs and measurable benefits before committing to a commercial provider.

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

Catalogue potential uses beyond the initial plugin lineup, including bus arrivals, toilets, water points and bicycle facilities. Track Discovered, Evaluated, Approved, Operational, Retired and Rejected states. Record rejection reasons. Discovery and approval never schedule work. Maintain datasets only for an established research or product purpose through version-controlled definitions.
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

Benchmark on-device and server calculation on identical inputs, including low-powered devices. Measure graph transfer size, startup time, peak memory, calculation and rerouting latency, and agreement on eligibility and optimal score. Verify rights to distribute graph data to clients separately from rights to process it on servers. Record blockers before committing to an engine or delivery strategy.

Compare a compressed Singapore-wide graph with geographic partitions, including journeys that leave and re-enter a partition. Check optimality against the complete network. Measure peak memory separately during transfer, decompression, graph initialization, route search and updates. Compare first use, delayed downloads and explicit downloads on constrained devices, including restart after interruption. Keep the graph layout and download trigger open until measured.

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

Support modular local development. Run the web UI against fixtures, plugins against relevant datasets, the API against a database, and processors against repeatable samples. Start Airflow and storage for pipeline integration and the complete environment for full integration.

## 4. Domain model and boundaries

Map provider: basemap styles, tiles, rendering capabilities and attribution.
Source: adapter for an external provider; handles retrieval, authentication, pagination and source-specific errors.
Dataset: independently identified, validated and materialized data product.
Processor: deterministic transformation consuming one or more dataset versions.
Plugin: developer-authored functional module consuming declared datasets and optionally contributing UI and server functionality.
Layer: visual representation of plugin output; not synonymous with plugin.
Dataset version: immutable snapshot with lineage, schema, validation history and freshness metadata. Track publication separately.

Sources do not own plugin behavior. Plugins should consume published datasets rather than call upstream APIs directly, except explicitly approved live-only integrations. Keep transport schemas separate from domain models. Normalize only where useful; do not force all source types into one universal schema.

## 5. Dataset DAG and orchestration

Raw inputs, derived datasets and published products describe roles independent of graph depth. Datasets without dependencies start at level 1. Each other level is one plus the deepest direct dependency level. Show levels for orientation. Schedule each branch as its inputs become ready, without waiting for unrelated work at the same level.

Follow [ADR 0006](../adr/0006-preserve-upstream-data.md). Reconcile disagreements per attribute using documented source precedence. Initially author verified corrections in version-controlled files with provenance, review history and expiry where applicable. Defer visual editing.

Use a common structure for qualitative assessments. Each transformation defines its own checks and interpretation. Record the affected attribute or output, evidence and source versions, method, conclusion and limitations. Distinguish verified, inferred and unknown values where relevant. Avoid universal numeric scores or a universal data schema.

Example: OSM raw + NParks raw -> normalized networks -> spatial enrichment -> routable graph -> routing plugin. The same normalized park connectors can also feed a visual overlay.

Each operational dataset has a developer-authored declarative definition that can reference reusable adapters, processors and validators. Select the file format during technical design. Include the following fields.
- ID, description, owner, schema version, dependencies.
- Source adapter or processor entrypoint.
- Schedule/freshness policy, retry policy and timeout.
- Storage format, validation rules, retention and license constraints.
- Publication strategy and downstream compatibility requirements.

Follow [ADR 0007](../adr/0007-separate-publication-from-orchestration.md). Generate Airflow orchestration, registry metadata, dependency views and documentation from version-controlled definitions. Verify scheduling support against the selected Airflow version. Show actual version lineage from build records. During an Airflow outage, continue serving eligible publications and report unavailable refresh actions.

Check source changes using ETags, provider versions, hashes or canonical content as appropriate. Detect cycles, missing dependencies and incompatible schemas before deployment.

When an input changes, build with the latest mutually compatible published inputs unless the definition requires tighter synchronization. Record the exact input versions used. Combine redundant requests and prevent simultaneous builds of the same output version. Preserve pending changes arriving during a build and re-evaluate them after it finishes. Allow urgent updates to bypass batching. Keep retries idempotent.

Record successful retrieval separately from meaningful change. Ignore nonsemantic timestamp changes. Automatically re-evaluate affected datasets when input versions, processors, configuration, schemas or relevant validation rules change. Allow forced rebuilds. Propagate changes only to affected descendants and skip redundant work when relevant outputs remain unchanged.

Refresh policies are per dataset. Weekly park connector and OSM refreshes and frequent weather refreshes are examples, not verified provider cadences. Tune after research. Support manual refresh, retry and backfill.

Configure freshness and failure behavior separately per dataset. A failed refresh can leave the last valid version fresh. Serve stale data with a warning when permitted. Restrict affected features at expiry and degrade gracefully when no usable version exists. Never extend permissions because a refresh failed.

Use periodic or frequent scheduled ingestion for materialized data. Permit explicitly approved on-demand integrations for time-sensitive information such as bus arrivals. Defer streaming until justified.

Retain permitted raw and intermediate artifacts. Use PostgreSQL for the registry, lineage, accounts and preferences, and PostGIS for queryable spatial features. Use S3-compatible object storage where justified for source files, archives, routing graphs and attribute packages. Use disposable local storage for temporary work. Apply spatial indexes and appropriate coordinate systems. Use WGS84 for interchange and evaluate SVY21 for local metric operations.

Publish validated versions atomically. Never replace the active dataset with a partial or failed build. Retain last-known-good versions according to policy; expose freshness and stale status. Garbage collect unreferenced artifacts safely. Do not emit secrets in logs.

Publish independently unless consumers require an atomic publication group. For example, keep the prior compatible group active if a required graph artifact fails validation. Omit incompatible optional shelter attributes until replacements are ready. Apply the same compatibility checks on rollback.

Record permissions for storage, transformation, combination, client distribution, attribution and cache expiry. Check permissions before each affected use and at publication, including downstream products. Block the affected use when rights are unresolved.

Retain historical versions according to license and storage policy. Permit administrators to roll back to retained, validated, compatible versions that remain permitted. Keep definitions in version control. Authorized operators can suspend or resume operations without changing definitions.

Regression cases include discovery without scheduling, unchanged retrieval, forced rebuilds, correction survival across refreshes, missing assessment evidence, denied distribution and incompatible rollback.

Use TDD for each new operational dataset through the agreed discovery and publication interfaces. Cover applicable source fixtures, schema, transformation output, determinism, qualitative checks, dependency propagation and publication. Verify real permitted samples separately. Include updates during a build, a failed group member, stale and expired data, and Airflow outages.

## 6. Application shell and plugin APIs

Use typed contracts for platform services and plugin capabilities. Each provider defines its own feature requests and results. Use viewport/bounding-box queries, pagination, simplification or vector tiles for large layers rather than sending whole national datasets to clients. Validate inputs and enforce authorization server-side.

Follow [ADR 0009](../adr/0009-implement-mapping-and-routing-as-plugins.md). Configure Mapping as the default workspace plugin on web and mobile. Both Mapping and Routing must be implementable entirely inside their respective plugins. No private first-party hooks, feature-specific shell branches or imports of provider internals.

| Owner | Public responsibilities |
| --- | --- |
| Shell | Register plugins and resolve capabilities. Host a persistent workspace surface, controls, panels, sheets, navigation and the launcher. Coordinate focus, accessibility, permissions and cleanup. |
| Platform services | Expose scoped settings, published datasets, device services, background work and authorized server handler registration to plugins. |
| Mapping plugin | Own the renderer, basemap, geocoding contribution, viewport, gestures, map controls, selection, layer ordering, legends and attribution. Expose map operations and events through a public capability. |
| Routing plugin | Own planning UI, scoring, graph loading, local and server computation, directions and navigation. Provide a directions action. Request points, draw routes and fit bounds through the mapping capability. |

Plugins supply loading, empty, stale, unavailable and error states within shared layouts. The data pipeline publishes inputs independently. Keep renderer handles private to Mapping and route engines private to Routing. Either plugin may ship client and server code through ordinary registration.

Prove API sufficiency through the agreed plugin lifecycle, browser and application API tests. Start with a failing test for mounting a registered default workspace. Exercise Mapping with Routing absent, then use a substitute map provider to exercise point selection, route display and cleanup. Verify a separate plugin can request directions, that server handlers enforce eligibility and that removing Routing leaves the viewport and unrelated layers intact. Check dependency boundaries so a passing workflow cannot conceal a private shell shortcut.

Keep animation purposeful and respect reduced-motion settings. Prefer icons for familiar actions, with accessible labels and tooltips; use text where icons are ambiguous. Avoid permanent explanatory clutter.

## 7. Plugin system

Ship only [local plugins](../adr/0004-ship-local-plugins.md) in V1. Each plugin declares ID, name, version, dataset dependencies, required and optional plugin dependencies, optional capabilities and supported platforms. Capabilities may include navigation tabs, standalone pages, layers, toolbar actions, panels, settings, feature inspectors, API handlers and computational services.

Keep each plugin’s metadata, implementation and tests together. Include only the web, mobile, server and shared code it needs. Prefer build-time discovery or generated registration when practical. Choose the simplest mechanism during foundation work. A plugin may contribute search, background computation, settings or other capabilities without a visual interface.

Read registration metadata independently of activation. Defer expensive code and resources until needed, including for stock plugins. Isolate rendering and asynchronous errors where practical, clean up affected contributions and offer recovery without discarding unrelated workspace state.

Separate shared domain logic from web/mobile presentation. A weather plugin may provide only an overlay; routing may provide a full workflow. Plugins manage their own state. The shell manages plugin lifecycle and panel placement. Only the active mapping provider owns the map renderer and selection. Validate dependencies and expose graceful degradation when unavailable. Do not implement dynamic third-party code loading or a visual plugin builder in V1.

Keep all plugins in one flat library. Tag each entry with its intended audience, the plugins it extends and its required and optional dependencies. Dependencies may span arbitrary depth. Validate compatibility and reject cycles separately from dataset graph validation.

Extensions are ordinary plugins. Hosts declare extension points for capabilities such as actions, panels and routing preferences. The routing plugin validates contributed attributes and retains control of scoring and mandatory restrictions.

Follow [ADR 0008](../adr/0008-mediate-plugin-capabilities.md). For example, Hawker Centres requests directions to a feature through the shell. The shell resolves the provider and coordinates access, activation and presentation. Plugins can request focus, bounds, highlighting, point selection, temporary markers, overlays and selection events. The mapping plugin arbitrates competing map interactions.

Declare required and optional datasets separately from plugin dependencies. Use them for access checks, lineage and operational health. Explain unavailable required data and omit affected optional functionality. Declare requested permissions such as location, dataset access, plugin storage and external services. Enforce protected operations at the server and respect device permissions. Defer uploads, untrusted execution, sandbox design and marketplace work to a dedicated review.

Use a shared settings interface with defaults, validation and explicit application, account, device, session or instance scope. Keep secrets outside ordinary preferences. Saved supports plugin-defined content and presentation through a common interface. Retain saved objects while disabled and restore access only when the plugin is enabled and authorized.

Before activation, resolve all required dependencies. Explain any inaccessible requirement and block activation. Ask once to enable all missing eligible requirements together. Never auto-enable optional dependencies. Before user deactivation, identify affected dependents and confirm disabling them. Remove only the affected contributions for optional dependencies. Apply administrative revocations immediately. Preserve settings and allow restoration when requirements return.

Test transitive requirements, cycles, incompatible versions, denied access, cancellation, optional contributions, revocation and restoration through the plugin lifecycle.

Develop fixture support alongside real plugins using the agreed TDD interfaces. Cover guest and account access, missing datasets, settings persistence, saved object restoration, map requests, web and mobile presentation, deferred initialization and failure recovery. Introduce reusable helpers as cases recur.

### Plugin access and personalized workspaces

Distinguish registered plugins (trusted modules shipped by the platform), available plugins (permitted for the current identity and platform), enabled plugins (active in the current workspace), and visible layers (individual display choices). Operational health is separate from all four.

Guests receive an administrator-configured stock set. PCN routing is required in the guest set, subject to operational suspension during incidents. Include the PCN overlay by default. Guests may browse the catalogue of additional plugins, but activation outside their permitted set prompts sign-in. The exact guest set is configurable, not hardcoded. No paid tiers or marketplace are required.

Authenticated users can enable or disable eligible plugins and persist their enabled set, navigation order/pinned shortcuts, plugin preferences and layer visibility across devices. Start with stock defaults for new accounts; do not overwrite existing preferences when defaults change. Preserve compatible guest choices at sign-in where practical. On logout, restore the guest workspace and clear account-specific client state.

Plugins declare optional navigation entries, page routes, panels, actions, layers and settings through typed contracts. The shell renders these contributions using shared components and controls placement, ordering, accessibility and lifecycle. No direct mutation of shell navigation or arbitrary third-party code. Use stable namespaced contribution IDs and platform-specific presentation. A plugin need not contribute a tab or page. Mobile may place overflow entries in the plugin launcher.

Enforce availability on the server for plugin APIs, restricted datasets, tiles and other protected resources; hiding UI is not authorization. Validate saved configurations against current eligibility and platform support. Disabling or revoking a plugin removes its active contributions, closes invalid views and returns to the map if necessary, without deleting saved preferences or unrelated state. Handle missing datasets and unavailable plugins gracefully. Administrators manage guest defaults and global availability separately from individual user choices.

Acceptance: guests can use stock routing and browse the catalogue; restricted activation and direct API access are blocked until eligible; enabling a plugin adds only its declared contributions; disabling removes them; preferences survive sign-in on another device; logout restores guest defaults; changing guest defaults does not overwrite account customizations.

Initial lineup, subject to data and licensing research:
- Mapping, PCN routing and the PCN network overlay are stock.
- Weather and haze, and Hawker Centres, are optional for signed-in users and initially off for guests.
- Defer activities/date ideas, including the neighboring application once an authorized API exists.

## 8. Routing specification

Follow [ADR 0005](../adr/0005-prefer-on-device-routing.md). Default to on-device calculation and offer server routing by explicit opt-in. Connectivity is still required for V1 data delivery. Apply the same routing rules in both environments.

Prefer a shared implementation where feasible. Guests and account holders choose execution per device. Sync profiles independently. For V1, discard precise server requests, including waypoints and weights, after calculation. Exclude precise locations from routine logs and analytics. Persist a route only when explicitly saved. Review map, search and download privacy separately.

Publish validated routing graphs as versioned datasets through the existing pipeline. Both environments use compatible published artifacts even during Airflow outages. Support independent delivery of supplementary attributes and check compatibility before use. Benchmark packaging options before deciding file boundaries.

Defer routing data downloads beyond map startup. Keep execution settings reachable before memory-intensive initialization, including with a cached graph. Show transfer progress and cache permitted data. Treat transfer and loading into memory as separate operations.

After interrupted initialization, keep the map usable and skip automatic reinitialization. Offer local retry, explicit server opt-in or continuing without initializing routing. Test a restart with a cached graph and verify no automatic retry or server request.

During navigation, retain the current graph version for the journey and prepare updates for later journeys. Handle verified closures affecting the current route immediately. Never continue recommending a known closed segment.

Build a traversable graph of nodes and directed edges. Edges carry geometry, length, allowed travel modes, access restrictions and multiple overlapping attributes (park connector, footpath, cycling path, road class, shelter, greenery, elevation, traffic exposure) where data supports them. Unknown attributes remain unknown, not false or zero by default.

Topology construction must account for intersections, crossings, grade separation, bridges, tunnels, one-way restrictions and disconnected components. Do not connect lines solely because they intersect geometrically. Spatial joins must use documented tolerances and confidence checks.

Only bridge missing geometry when independent evidence confirms a traversable connection. Record that evidence. Show unverified gaps as dashed straight lines for inspection in admin. Exclude them from route calculation and navigation.

Hard constraints (legal access, travel mode, known closures) cannot be overridden by preference sliders. Soft preferences influence nonnegative generalized edge costs. A possible baseline is length multiplied by a bounded positive factor derived from normalized edge attributes and user preferences. Unknown attributes contribute neither a reward nor a penalty. Choose and document the formula and defaults after experiments. Avoid negative edge weights; use Dijkstra or an admissible A* heuristic as appropriate. Do not assume precomputed shortest-path accelerators remain valid under arbitrary weights.

Route request: origin, destination, travel mode, routing profile and optional ordered waypoints. Snap endpoints to eligible network edges with distance limits; explain failure when no route exists. Return geometry, distance, estimated duration, instructions, graph version, relevant attribute summaries and warnings. Keep user-selected preferences consistent during rerouting.

Minimize total route score. With every slider at neutral, return a shortest eligible route. Equal nonzero settings still express preferences. Omit user-defined strict exclusions and distance caps.

Benchmark length × exp(−Σ weight × normalized attribute) against a bounded linear model. Bound extreme combinations and keep traversal costs positive. Evaluate discrete events such as crossings separately. All preference effects must vanish at neutral.

Offer continuous avoid-to-prefer sliders with a neutral midpoint and individual resets. Evaluate PCN coverage, cycling paths, footpaths, shelter, greenery, traffic exposure, elevation, crossings, stairs and distance. Expose only preferences supported by sufficiently reliable data.

Keep the initial preset list small and extensible. Include Prefer PCN. Running uses pedestrian access rules and may use a different duration estimate. Driving remains outside V1. A routing profile stores slider weights. Guests may adjust them for the session. Signed-in users can save, rename, duplicate and sync profiles. Defer public sharing.

Preserve weights for unavailable extensions, explain their temporary omission and exclude them from scoring. Restore their effect when the extension returns.

Always include an optimal route. Show up to three distinct routes total. An alternative qualifies when its score is at most best score × (1 + tolerance / 100), where tolerance is a user-selected percentage independent of the weights. Rank qualifying alternatives by cost and path diversity. Tune overlap thresholds experimentally. Return fewer routes when candidates are too similar.

Explain distance, duration, attribute coverage, unknowns and trade-offs. Allow highlighting individual attributes along a route.

Allow adding and reordering waypoints. Defer automatic stop ordering. Explore recreational loops after point-to-point routing, including trips with intermediate stops that return to the origin.

Regression cases include neutral sliders against a known shortest path, equal nonzero sliders, missing attributes, unverified gaps, ordered stops and a preferred route substantially longer than the shortest route. At a best score of 100 and 20% tolerance, 120 qualifies and 121 fails. Check duplicate suppression, extension weight restoration and absence of server route requests without consent.

Test identical route inputs across execution environments for eligibility and optimal score. Exercise incompatible attribute versions, graph updates during navigation, verified closures, cached calculation without connectivity, device-local opt-in and recovery after interrupted initialization. Verify that routine telemetry excludes precise locations.

Test against synthetic graphs with known optima and real Singapore fixtures. Verify prohibited edges are never selected, costs remain valid, disconnected routes fail gracefully, and increasing a preference has the intended effect on controlled examples.

## 9. Navigation and mobile

Support route planning and real-time navigation as product requirements. Separate routing computation, navigation state machine and platform services.

Navigation engine tracks route progress, map matches noisy GPS observations, detects sustained deviation, generates or consumes maneuver instructions, and requests reroutes. Avoid repeated reroutes caused by GPS jitter. Account for Singapore high-rise and underground environments, uncertain heading, lost GPS and poor connectivity.

Platform adapters provide location permissions, GPS, compass, background location and text-to-speech. Verify iOS/Android permission flows, background execution, battery impact and app-store policies. Native map rendering is not itself a navigation SDK.

Deliver incrementally: route planning -> foreground live progress -> turn instructions and voice -> automatic rerouting and background navigation. Guaranteed offline maps and navigation remain future work. The web client should support foreground location where available; do not promise reliable browser background navigation.

Use the same application API and shared schemas for web and mobile. Share pure business logic where practical, not necessarily UI components. Never store precise location histories by default. Explain permissions and minimize retention.

## 10. Authentication and external integration

Guest users can explore the base map and plan/navigate through the stock routing plugin. Require accounts for activating additional eligible plugins, persisting customized workspaces, cross-device synchronization and saved places, routes and routing profiles. Guest adjustments last for the session. Start with Google sign-in; add Apple sign-in as needed for iOS release requirements. Verify current platform policies.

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

Use one failing behavioral test followed by the minimum passing implementation per change. Agreed test interfaces are catalogue discovery, dataset publication, routing, plugin lifecycle, application API, browser workflows and navigation. Pair repeatable fixtures with provider verification, representative Singapore routes and physical-device testing.

Tests: source adapter fixtures, transformation determinism, schema validation, DAG cycle detection, lineage, atomic publication, plugin lifecycle, API contracts, auth/authorization, routing correctness, web end-to-end flows and native device navigation tests. Include Airflow-down and upstream-failure scenarios, GPS permission denial, missing datasets and stale data.

Respect Singapore PDPA and provider terms; research applicable obligations before launch. Minimize collection of personal data, protect secrets, apply rate limiting and validate external content. Use least privilege and dependency scanning.

## 13. Delivery roadmap and gates

1. Research: catalogue discovery, licensing, basemap/geocoder evaluation, routing proof of concept. Gate: defensible source and engine choices.
2. Foundation: monorepo, responsive plugin shell, default mapping plugin, shared contracts, local deployment and CI. Gate: the mapping plugin alone provides a working map and search with attribution.
3. Data platform: Airflow, registry, storage, versioned pipelines, admin preview and failure isolation. Gate: upstream change triggers downstream rebuild; app survives Airflow outage.
4. Routing plugin and graph pipeline. Verify synthetic correctness and representative Singapore routes through plugin APIs without modifying the shell for routing.
5. Plugin expansion: park connector overlay plus at least one materially different data plugin, then approved discovery plugins. Gate: shared plugin contracts proven without speculative SDK.
6. Accounts: guest access, Google sign-in, saved settings and synchronization. Gate: auth and access-control tests, guest catalogue gating, persisted plugin configuration and dynamic navigation.
7. Mobile/navigation: native clients, foreground GPS, instructions, rerouting, background operation. Gate: real-device field testing on Android and iOS.
8. Release hardening: performance, accessibility, privacy, attribution, deployment, backups and operational runbooks.

These are implementation milestones, not calendar estimates. The first public web beta precedes native navigation.

## 14. Agent workflow and documentation

Use relevant installed Matt Pocock skills (including Grill with Docs where available), Frontend Design and Vercel web/design/composition skills. Inspect actual skill availability and instructions in the target environment; do not claim they were invoked here. Ask before installing dependencies or skills when required by environment policy.

Start by reading the repository and this handoff, then conduct research and challenge assumptions with the product owner. Produce a current PRD, domain glossary, architecture, data catalogue, implementation plan and acceptance tests. Keep decisions traceable but avoid contradictory historical instructions in active docs. Replace obsolete requirements; rely on version control for history. Keep a small explicit list of unresolved decisions.

Greenfield refactoring and destructive migrations of disposable development data are allowed when they simplify the design. This is not permission to delete production data, unrelated files, credentials or user-owned assets. Keep changes scoped and reviewable. Prefer small vertical slices, existing libraries and shared components over duplicate abstractions. Test each slice before expanding scope.

## 15. Open decisions and assumptions

- Basemap, geocoder, routing engine, exact source licenses and dataset coverage require research.
- Validate the initial plugin lineup and refresh cadences against source research.
- Native navigation milestones and performance targets need confirmation.
- Proposed repository layout, API shape, storage choices and cost formula are recommendations, not immutable requirements.
- Google sign-in is prioritized; Apple requirements must be verified.
- Existing date-ideas API integration is dependent on that service's development.
- No external dataset audit, engine benchmark or skill verification has been performed in preparing this handoff.

The receiving agent should resolve these questions with evidence, not silently turn assumptions into requirements.

## 16. UI reference revision

Use [UI and navigation specification V3](navigation-and-ui-spec.md) and its three new reference boards. Web and mobile must expose the same eligible plugin workflows with platform-appropriate presentation; see the navigation state matrix and mockup discrepancy notes. Earlier mockups are superseded.
