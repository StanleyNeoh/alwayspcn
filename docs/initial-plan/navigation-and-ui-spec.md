# Singapore Geospatial Platform — UI and Navigation Specification

> Initial proposal. Use the [project documentation](../README.md) for current features, setup and verification.

Companion to `singapore-map-handoff.md`. This specification supersedes earlier landing-page and navigation concepts where they conflict. Mockups are visual references, not authoritative feature lists. All sample map geometries, metrics and ratings are illustrative.

## 1. Design principles

- Launch directly into the map on web and mobile. No marketing homepage, travel marketplace, promotional hero, or mandatory onboarding.
- The map is the persistent workspace. Opening a plugin should not reset the viewport or navigate away unless necessary.
- Keep the core shell independent of plugin functionality. No hardcoded Map, Route, Food, Weather, Activities, Explore or Navigate destinations.
- Use compact, modern, accessible icon controls with tooltips on desktop and accessible names on all platforms. Mobile uses short labels where discoverability requires them.
- One action, one canonical entry point. Avoid duplicated toolbars, tabs, menus and settings.
- Prefer progressive disclosure, contextual panels, bottom sheets and menus over standalone pages.
- Use shared design tokens and components; adapt layouts to platform conventions.

## 2. V3 visual references (pending product-owner approval)

- [Web: guest and personalized workspaces](web-map.png)
- [Mobile: guest, plugins, layers, discovery and navigation](mobile.png)
- [Admin: dataset inspection and plugin registry](admin.png)

These replace the earlier visual references. All maps, metrics, branding and data are illustrative. The written specification overrides the following known mockup discrepancies:
- Web: a disabled Weather plugin must not appear in Layers; the Hawker Centres shortcut must be a real shell-managed navigation contribution, not a hardcoded control. Map returns to the workspace without resetting its viewport.
- Mobile: no introductory marketing screen, automatic Explore/Near you sheet, or More plugins coming placeholder. PCN routing is a stock plugin, not built into the shell. Hawker Centres can contribute a real page or navigation shortcut; weather is illustrated as layer-only. Account access must also be present for guests.
- Admin: guest-default and global availability switches belong to the plugin registry, not dataset details. Do not add runtime Add Plugin or Add Dataset controls for developer-authored definitions. Registry and datasets are separate destinations; the combined board illustrates both, not a single required page. Include Versions in dataset details. Mapping supplies basemap and layer controls.

## 3. Web application

### Persistent workspace

The shell mounts the configured default workspace plugin. Mapping contributes the Map destination, map controls, Layers and location search. Keep the workspace mounted while opening other panels. Routing contributes its own planning and navigation interfaces.

| Entry | Purpose | Behavior |
|---|---|---|
| Map / logo | Return to map workspace | Close active panel without resetting viewport; no separate homepage |
| Search | Find locations | Floating search; results in contextual panel; select to focus map |
| Plugins | Discover and activate available capabilities | Opens plugin launcher; optional pinned shortcuts within the same launcher/rail |
| Layers | Manage visible layers | Toggle, reorder where supported, adjust opacity and inspect legend/attribution |
| Saved | Access saved places, routes and plugin-supported objects | One contextual panel; sign-in prompt only when required |
| Account / settings | Identity and global preferences | One menu with sign-in, settings and logout; admin link only for authorized users |
| Map controls | Zoom, locate, orientation | Compact map-edge controls; show only applicable actions |

Search and map controls are not navigation tabs. Map is the default workspace, not an additional competing destination. Plugins and Layers each have exactly one canonical control; do not duplicate them in both top bar and side rail.

### Plugin panels

An enabled plugin can contribute navigation tabs, standalone pages, an icon, contextual panel, map layers, settings and actions through shell-managed contracts. The route plugin contributes origin/destination inputs, walking/cycling selection, routing profile presets, signed preference sliders, ordered waypoints, route comparisons and navigation entry. Weather may contribute a layer and legend without requiring a panel. Food and activities may contribute search/filter capabilities and feature details. These are examples, subject to availability and research.

Keep the plugin library flat. Show who each plugin is for, which plugins it extends and its dependencies. Confirm required activations together and warn before disabling dependents. Explain unavailable profile weights and retain their values.

Offer a small set of routing presets, adjustable alternative tolerance and up to three distinct routes. Default to on-device routing. Offer explicit server opt-in for lower-powered devices. Apply these behaviors on web and mobile.

Guests and signed-in users can choose execution on this device before the graph loads. Show download progress. On a recoverable resource failure, explain the issue and offer retry, explicit server calculation or cancellation. Keep the map and routing settings usable without loading the graph.

If initialization was interrupted, open the map without retrying. Explain the interruption without assuming its cause. Offer retry, server routing by consent, or continued map use without routing.

No route panel is open by default. A plugin with unavailable data displays a concise reason and last-known freshness when relevant. Do not show nonfunctional placeholder tabs.

### Other views

- Feature details: contextual panel or popover with relevant attributes, attribution, save and plugin actions.
- Settings: one dialog or dedicated view for appearance, map defaults, account and privacy; plugin-specific settings are owned by plugins.
- Authentication: contextual sign-in flow, not a permanent navigation destination.
- No standalone About, Explore, Activities, Weather, Reviews, Dashboard or Help page in V1 unless a demonstrated requirement warrants it.

## 4. Mobile application

### Navigation

Bottom navigation: Map, Plugins, Saved. Account/settings is accessed through an avatar or menu, not a fourth permanent tab. Use a map-first startup screen, floating search, location and layer controls. If usability testing shows the plugin launcher works better as a floating control, simplify the bottom bar rather than keeping both.

| Entry | Purpose |
|---|---|
| Map | Persistent map, search, selection and location |
| Plugins | Launch available plugin workflows or manage activation |
| Saved | Saved places/routes and supported saved objects |
| Account menu | Sign-in, settings, permissions and logout |
| Layers control | Visibility, legends and attribution |

Use bottom sheets with collapsed, intermediate and expanded states for search results, feature details, route planning and plugin controls. Do not stack multiple competing sheets. Preserve map position when switching panels. Support native back gestures and Android back behavior.

### Route plugin mobile flow

Open plugin -> choose endpoints -> walking/cycling -> adjust preferences -> inspect route -> start navigation -> live progress and instructions -> end navigation. During navigation, hide ordinary navigation chrome where appropriate; keep exit, recenter, voice toggle and route status accessible. Handle denied permissions, GPS loss, rerouting and network failures. Restore the map workspace on exit.

Do not add a separate Home feed, Explore feed, Deals, Bookings, or hardcoded weather/navigation tabs. Enabled plugins may contribute their own meaningful navigation entries. Do not include driving/transit selectors in V1. Guest map use and navigation remain available.

## 5. Admin console

Admin is a protected web-only operational workspace. No mobile admin application required. Open Datasets by default.

| Navigation | Purpose |
|---|---|
| Datasets | Searchable registry of raw and derived datasets, freshness, active version, health and actions |
| Sources | Source adapters, provider metadata, licensing, connectivity and permitted configuration |
| Plugins | Registered plugins, dependency health, capabilities and supported platforms |
| Airflow | Authorized external link to orchestration UI; not a duplicate pipeline dashboard |
| Settings | Only actual application-wide operational settings; omit if none exist |

### Dataset detail

Use one detail workspace with Overview, Lineage, Preview and Versions as contextual tabs only when meaningful. Overview contains schema, status, refresh policy and source attribution. Lineage shows upstream/downstream dependencies and versions. Preview provides table or map according to data type and permissions. Versions lists materialized versions and publication state. Include authorized refresh/retry actions and links to relevant Airflow runs. Configuration files remain the source of truth; avoid UI edits that create a competing configuration store.

Show qualitative assessment evidence and limitations, licensing restrictions and the last successful check separately from the last meaningful change. Authorized admins can suspend and resume operations and roll back to compatible, permitted versions. Explain unavailable actions and audit changes.

Show the last refresh outcome separately from freshness. Distinguish declared dependencies from actual input versions in Lineage. Identify publication groups in Versions and explain why a required member blocks publication. Keep eligible published data accessible if Airflow is unavailable.

For network inspection, display unverified gaps as dashed straight lines labeled as unverified. Keep these lines out of navigable routes.

### Source detail

Show adapter identity, endpoints, dataset inventory, licensing and connectivity status. Secrets must never be displayed in plaintext. No separate credentials management page unless needed.

### Plugin detail

Distinguish required and optional plugin dependencies from dataset dependencies. Show status, supported platforms, contributed layers and capabilities. Provide controls for global plugin availability and the default guest plugin set; distinguish these from user-level activation.

### Exclusions

No generic Overview dashboard, vanity analytics, duplicate pipeline execution history, separate job scheduler, billing, marketing CMS, or standalone user-management page by default. Add user administration only if actual support or role-management workflows require it. Airflow owns orchestration monitoring, retries, scheduling and execution logs; application admin owns dataset publication and plugin availability.

## 6. Shared interaction contracts

- Plugins declare capabilities, supported platforms, permissions and required and optional datasets. Visual contributions are optional.
- The shell owns layout, focus, navigation state and plugin lifecycle. Mapping owns the viewport, feature selection and layer ordering. Plugins request map interactions through its public capability.
- Distinguish plugin activation from layer visibility: a plugin may have several layers or no layers.
- Avoid orphaned UI when a plugin is disabled or unavailable. Clean up its panels and layers without losing unrelated state.
- Deep links should restore supported map position, feature or plugin context without requiring separate top-level pages.
- Provide accessible focus, keyboard controls, touch targets, reduced motion, error states and attribution.
- Use contextual empty states rather than permanent instructional text.
- Group and filter search results from enabled plugins by source or category. Show results as they arrive. A slow or failed provider must leave other results usable. Allow specialist search within a plugin.
- Show actions only for applicable feature types with available capabilities. For example, a water point can offer Add as waypoint when routing is available.
- Preserve plugin-defined saved objects across deactivation. Restore access on eligible reactivation. Keep unrelated panels, layers and saved items usable during plugin failures.

### Guest and signed-in navigation

Guests start on the map with the administrator-defined stock plugin set (Mapping, PCN routing and PCN overlay initially, weather off). The plugin catalogue is discoverable without signing in. Additional eligible plugins show a contextual sign-in action rather than dead tabs. Do not render navigation contributions from plugins that are not enabled.

Signed-in users can activate/deactivate eligible plugins, customize navigation order or pinned shortcuts, and synchronize plugin preferences and layer visibility. The shell owns layout and style; plugin contributions can open standalone pages or contextual map panels. On mobile, use a bounded navigation bar and put overflow in the plugin launcher. Do not add empty tabs just to fill available space.

On logout restore the guest configuration. On disable/revocation remove contributed navigation and layers, return to the map if the active page is removed, and preserve unrelated workspace state. Server-side authorization applies even to direct links. Admin plugin settings expose stock defaults and global availability without duplicating individual user preferences.

## 7. Acceptance criteria

1. Opening either client reaches the map directly without authentication or promotional content.
2. Disabling a plugin removes its contributed actions and layers without breaking the core shell.
3. Adding a plugin does not require editing hardcoded navigation for each client.
4. Every visible control has a working purpose; no duplicate or placeholder tabs.
5. Opening/closing a plugin preserves viewport and unrelated layer state.
6. Route planning and navigation are available through the route plugin only; walking and cycling are the initial modes.
7. Admin can inspect dataset freshness, lineage, preview and versions, and reach relevant Airflow runs.
8. The map remains usable when Airflow is offline and published data is available.
9. Web and mobile support guest use, contextual sign-in and accessible navigation.
10. Guest catalogue browsing works without sign-in; restricted activation prompts sign-in; signed-in customization persists across devices; logout restores guest defaults.
11. Mockup discrepancies are resolved in favor of this specification, not copied blindly.
12. Delay one plugin search and fail another. Other results remain selectable. Selecting Directions from a compatible result opens the routing workflow for that location.
13. Disable and re-enable a plugin with saved items. Verify restoration, access checks and preservation of unrelated state.
14. In a test configuration without Routing, Mapping still opens, searches and displays layers. Register Routing and verify it can select endpoints, display a route and release its overlays through public capabilities.

## 8. Product defaults

Saved requires sign-in for places, routes and routing profiles. Guests can adjust preferences during their session. Admins must retain PCN routing in the guest set but can suspend it during incidents. Validate navigation through usability testing. This is a navigation specification, not a claim that all illustrated features are implemented or that source data has been verified.

## 9. V3 navigation state and parity contract

Use the following state matrix as the implementation and visual QA reference. The initial stock set includes Mapping, PCN routing and the PCN overlay; weather remains an administrator-configurable option, not a fixed policy.

| State | Visible navigation | Plugin contributions | Layers |
|---|---|---|---|
| Guest | Map, Plugins, Saved, account menu | PCN route action | Enabled PCN overlays |
| Guest catalogue | Same shell | Weather and Hawker Centres discoverable; sign-in to enable | Unchanged |
| Signed in, stock only | Same shell | PCN route action | Enabled PCN overlays |
| Weather enabled | Same shell | No extra tab in this example | Weather toggle added |
| Hawker Centres enabled | Same shell | Hawker Centres page or shortcut added | Hawker overlay toggle added |
| Hawker Centres disabled | Same shell | Hawker entry and open page removed | Hawker overlay removed |
| Logout | Guest shell | Restore stock contributions | Restore guest layer state |

### Placement rules
Web: compact shell controls plus a dynamic plugin shortcut region. Mobile: Map, Plugins and Saved remain the stable bottom destinations; allow a pinned plugin destination when space permits, with overflow in Plugins. Never shrink touch targets to accommodate extra plugins. Both clients expose every eligible enabled plugin workflow, including standalone pages, settings, saved items, layers and routing. A platform adapter may change presentation, not silently remove functionality. Native background GPS is a documented platform-specific enhancement; web supports foreground navigation where browser capabilities allow.

### Verification scenarios
- Enable Hawker Centres on web; sign in on mobile and verify its page, overlay and preferences are available. Disable on mobile and verify removal on web after synchronization.
- Enable Weather without creating a navigation tab. Hide its layer without disabling the plugin. Disable it and verify its layer control disappears.
- Guest direct links and API requests for restricted capabilities fail safely; catalogue activation opens contextual sign-in. Cancel returns to the prior map state.
- Revoke a plugin while its page is open; return to map and retain unrelated state. Logout clears account-specific state.
- Admin changes stock defaults; new guest sessions reflect the change without overwriting existing account preferences. Airflow remains an authorized external link.
- Check every mockup control against a real workflow; remove illustrative controls with no implemented purpose.
