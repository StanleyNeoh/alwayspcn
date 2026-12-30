# AlwaysPCN — Singapore map, plugin platform and data pipelines

Triage: ready-for-agent
Status: open

> Original product proposal. For implemented features, current setup and retired interfaces, see the [project documentation](../../docs/README.md). The stories include proposed capabilities outside the present planner.

## Problem Statement

People walking or cycling in Singapore want to choose a journey based on the paths they prefer, see what a detour buys them and know where the data is incomplete. Everyday needs vary from finding a park connector to finding food or checking the weather. A fixed interface makes those choices harder. Developers need to add those capabilities without changing the application shell. Operators need to explain the evidence behind a feature and keep the map usable when a feed or scheduler fails.

## Solution

Open directly on an interactive Singapore map. Ship Mapping and Routing as Local Plugins using the same public capabilities available to other developers. Publish validated, traceable data independently of the clients. Prove the design with a real source flowing through ingestion to an inspectable PCN Layer, then plan trips and add a materially different data plugin. Deliver a responsive web beta before native clients and live navigation.

## User Stories

### Map and discovery

1. As a guest, I want to open the map immediately, so that I can explore without signing in.
2. As a visitor, I want to pan, zoom, orient and locate myself with permission, so that I can understand my surroundings.
3. As a visitor, I want attributed place search and feature details, so that I can verify where I am going.
4. As a visitor, I want results grouped by provider with filters, so that a slow plugin does not hide other results.
5. As a map user, I want to inspect PCN paths and their sources, so that I can judge the network coverage.
6. As a map user, I want to toggle, reorder and adjust supported Layers independently, so that I can declutter my view.
7. As a map user, I want panels, sheets and supported deep links to preserve unrelated map state, so that I can return to my task.
8. As a keyboard or touch user, I want accessible controls, predictable focus and reduced motion, so that I can operate the map comfortably.

### Plugins and accounts

9. As a guest, I want to browse the flat plugin library and see dependencies, so that I can understand available capabilities.
10. As a guest, I want a contextual sign-in prompt for restricted activation, so that cancelling leaves my map intact.
11. As a signed-in user, I want to approve required dependencies together, so that optional plugins stay under my control.
12. As a signed-in user, I want to see which dependents will stop before disabling a plugin, so that I can choose whether to proceed.
13. As a signed-in user, I want my enabled plugins, pins, layer visibility and account preferences on both clients, so that my Workspace follows me.
14. As a signed-in user, I want to save places, routes and Routing Profiles, so that I can reuse them after switching devices.
15. As a returning user, I want unavailable plugin settings and Saved Objects preserved, so that eligible reactivation restores my work.
16. As a shared-device user, I want logout to clear account data and restore guest defaults, so that another person cannot access my Workspace.
17. As an administrator, I want separate global availability and guest defaults, so that I can suspend a plugin without overwriting account choices.
18. As a plugin developer, I want to provide a workspace, UI, server handlers or computation using public interfaces, so that my feature can ship independently of shell changes.
19. As a plugin developer, I want another plugin to supply an action such as directions, so that I can reuse it without importing its implementation.
20. As a map user, I want a failed plugin isolated, so that unrelated actions and Layers remain usable.

### Data and operations

21. As a researcher, I want repeatable catalogue discovery across formats and pages, so that I can identify gaps without scheduling every source.
22. As a researcher, I want evidence for rights, costs, quality and coverage for each use, so that I can distinguish viable sources from candidates.
23. As a data maintainer, I want conflicting inputs kept separately, so that I can explain reconciliation per attribute.
24. As a data maintainer, I want reviewed Local Corrections to survive refreshes, so that verified fixes remain traceable.
25. As a data maintainer, I want relevant content and processor changes to trigger affected builds, so that unchanged downloads waste no work.
26. As a data maintainer, I want concurrent changes coalesced without losing later updates, so that published outputs converge on compatible inputs.
27. As an operator, I want the actual input versions for each output, so that I can reproduce a transformation.
28. As an operator, I want to inspect freshness, schema, licensing, qualitative evidence and permitted previews, so that I can diagnose defects.
29. As an operator, I want authorized refresh, retry, backfill and suspension controls with Airflow links, so that I can recover operations.
30. As an operator, I want atomic publication and compatible rollback, so that consumers never see half a required group.
31. As a consumer, I want stale warnings and expiry behavior specific to each dataset, so that I know when information is usable.
32. As a visitor, I want the last eligible publication during outages, so that a failed upstream refresh does not take down the map.

### Routing and navigation

33. As a guest, I want walking and cycling routes that respect mode, access and closures, so that preferences cannot select prohibited paths.
34. As a planner, I want nearby eligible endpoints or a clear failure, so that a network gap never becomes an invented crossing.
35. As a planner, I want neutral weights to select a shortest eligible route, so that I have a predictable baseline.
36. As a cyclist, I want signed sliders and a Prefer PCN preset, so that I can favor connectors even on a longer journey.
37. As a walker, I want unknown attributes identified, so that missing evidence carries no reward or penalty.
38. As a planner, I want up to three distinct alternatives within my score tolerance, so that I can compare meaningful trade-offs.
39. As a planner, I want distance, duration, coverage, highlighted attributes and warnings, so that I can understand a recommendation.
40. As a planner, I want to add and reorder Waypoints, so that I can visit places in my chosen order.
41. As a user, I want local calculation by default and server opt-in per device, so that I choose where a route is computed.
42. As a user with limited memory, I want settings and recovery before graph initialization, so that an interrupted attempt cannot trap me in a crash loop.
43. As a traveler, I want cached routing when sufficient permitted data exists, so that a connection loss need not end my trip.
44. As a traveler, I want a journey to retain its graph version while responding to verified closures, so that updates do not disrupt progress or direct me onto closed paths.
45. As a traveler, I want foreground progress with clear GPS and network loss states, so that I know when guidance is uncertain.
46. As a traveler, I want turn instructions, voice controls, recenter and exit, so that I can follow or end a journey.
47. As a traveler, I want rerouting after sustained deviation with my preferences intact, so that jitter does not trigger repeated recalculation.
48. As a native app user, I want eligible web workflows and permission-aware background navigation, so that I can continue a trip on my phone.

## Implementation Decisions

- Respect ADRs 0001–0009. Apply relevant skills at each decision, choose the simplest proven approach and keep disposable greenfield data separate from future production compatibility commitments.
- Research precedes product implementation. Produce reproducible discovery, permitted samples, machine-readable inventory, findings, provider compatibility matrix, routing benchmark, recommended plugins and explicit go/no-go criteria. Assess data.gov.sg, OneMap/SLA, OSM, NParks, LTA, NEA/MSS, Google Places and official Instagram interfaces separately. Record inaccessible entries, rights for each use, quotas, attribution, retention and costs. Prefer public data and open source. Never infer permission from access.
- Verify connectivity at crossings, bridges, tunnels and separated levels. Measure unmatched PCN segments. Compare pgRouting, GraphHopper, Valhalla and a simple graph baseline for per-request weights. Test compressed national and partitioned graphs, peak memory at every loading stage, latency, restarts and parity. Engine, providers, packaging, download trigger and numeric targets await evidence.
- The shell mounts a configured workspace, manages layout, lifecycle, focus and permissions, and exposes scoped platform services. Mapping owns the renderer, basemap, geocoding, selection, interactions and Layers. Routing owns the planner, engines, server handlers and guidance. Replacement providers use the same public contracts. No hardcoded feature branches or privileged hooks.
- Local Plugins declare stable IDs, versions, platforms, capabilities, permissions, audience, extension points and separate required or optional plugin and dataset dependencies. Validate compatibility and cycles. Activate eligible requirements together after confirmation. Remove affected contributions on deactivation or immediate revocation. Keep optional failures local. Defer expensive code and resources. Build reusable fixtures as needed.
- Open on Mapping with PCN routing and overlay as stock. Guest routing remains required except for operational suspension. Offer Weather and Hawker Centres to accounts only if viable. Use one launcher and one Layers control, compact web panels, one active mobile sheet and Map, Plugins and Saved destinations with overflow. Avoid placeholder controls. Written behavior takes precedence over mockups.
- Use Google sign-in first with provider-independent identity. Verify Apple requirements before iOS release. Authorize protected data, handlers, tiles and direct links server-side. Start new accounts with stock defaults and retain compatible guest work where practical. Preserve existing customizations when defaults change. Separate session, device and account persistence. Keep precise histories off by default.
- Separate the Discovery Catalogue from Operational Datasets. Version-controlled definitions drive dependency validation, registry, documentation and Airflow. Compute levels from the deepest input without global barriers. Build against latest compatible publications unless stricter timing is declared. Record exact Lineage and qualitative evidence, method, conclusion and limitations. Keep corrections versioned separately.
- Re-evaluate affected descendants for meaningful input, processor, configuration, schema and validation changes. Coalesce work and recheck pending changes. Preserve last valid publications on failure. Validate use rights and compatibility on publication and rollback. Switch required Publication Groups atomically. Apply dataset-specific freshness policies independently of refresh status.
- Use PostgreSQL/PostGIS for queryable data and S3-compatible storage where justified for artifacts. Serve publications independently of Airflow. Allow approved live integrations for time-sensitive data. Protect the web admin console, default to Datasets, separate Sources and Plugins, audit privileged actions and link to authorized Airflow runs.
- Minimize positive path costs. Benchmark bounded linear and exponential models. Neutral weights recover shortest distance. Unknown attributes are neutral. Respect directed access, mode and closures. Exclude unverified gaps from navigation. Distinguish tied or near-optimal alternatives by path overlap. An alternative qualifies up to the best Route Score multiplied by one plus the selected percentage divided by 100.
- Share routing logic where feasible. Keep graph download and initialization separate. Skip automatic retry after interruption. Offer retry, explicit server use or continued map access. Discard precise server requests after calculation and exclude coordinates from routine telemetry. Pin active journeys to compatible graph versions and respond to verified closures.
- Release responsive web planning first. Follow with native clients, foreground progress, instructions, voice, rerouting and native background operation. Verify real devices, accessibility, attribution, monitoring, recovery and privacy before release.

## Testing Decisions

Use the seven previously agreed public interfaces. There is no existing application test suite. For each behavior, observe a failing test, implement the minimum passing change and rerun earlier checks. Assert observable outcomes with independent expectations. Avoid testing private calls or reconstructing the implementation. Keep external live checks separate from deterministic CI.

| Interface | Evidence |
| --- | --- |
| Catalogue discovery | Paginated fixtures with duplicates, inaccessible entries, mixed formats and partial failures produce an honest inventory. |
| Dataset publication | Versioned outputs demonstrate transformation quality, determinism, lineage, change propagation, atomic failure, rollback and Airflow independence. |
| Plugin lifecycle | Mount a substitute map, exercise required and optional dependencies, restore disabled contributions and isolate provider errors. |
| Application API | Verify access across identities, direct links, administrative actions, preference persistence and consent for route requests. |
| Routing | Use known synthetic optima and permitted Singapore fixtures. Compare execution modes, closures, disconnected paths, ordered stops and the inclusive 120 versus 121 cutoff at score 100 and 20% tolerance. |
| Browser workflows | Exercise guest startup, search, overlay, sign-in cancellation, logout, deep links, keyboard use and recovery after interrupted graph initialization. |
| Navigation | Replay noisy traces, sustained deviations and GPS loss. Complement with Android and iOS field checks for permissions, battery, background operation and parity. |

## Out of Scope

Driving and public-transit journey planning, global coverage, guaranteed offline navigation, public profile sharing, automatic stop ordering, recreational loop generation for the first release, runtime plugin uploads, untrusted code, a marketplace, a visual pipeline editor and duplicating Airflow monitoring. Defer the date-ideas integration until an authorized API exists.

## Further Notes

The unanswered personalization interview remains open. Named workspaces, collections, sharing links, conflict policy and detailed admin roles have no approval yet. Treat mockup content, provider availability and performance claims as unverified. Revisit ADR 0003 before accepting real user data. A failed research gate needs a revised decision before dependent implementation proceeds.
