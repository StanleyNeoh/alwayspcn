# AlwaysPCN

AlwaysPCN is a map, route planner and navigation app for walking and cycling in Singapore.

## Language

**Park Connector Network (PCN)**:
Singapore’s network of park connectors. A route that favors the PCN can also include other eligible paths.
_Avoid_: PCN-only network for routing

**Workspace**:
The map view, enabled **Plugins**, **Map Buttons** and **Layer** settings a person uses together.
_Avoid_: Dashboard

**Plugin**:
A feature that can contribute workflows, actions or **Layers** to a **Workspace**.
_Avoid_: Tab, layer

**Local Plugin**:
A **Plugin** supplied as part of an AlwaysPCN release.
_Avoid_: Offline plugin, device-local plugin

**Stock Plugin**:
A **Plugin** included by default for guests and new accounts.
_Avoid_: Core feature, local plugin

**Available Plugin**:
A **Plugin** the current person is permitted to use on their platform. Its data may be temporarily unavailable.
_Avoid_: Healthy plugin

**Enabled Plugin**:
A **Plugin** active in a particular **Workspace**.
_Avoid_: Installed plugin

**Map Tool**:
A feature someone can open and use on the map, such as **Plan route**, **Map layers** or **Rainfall**. A **Plugin** can supply a tool.
_Avoid_: Widget, plugin when referring to the user-facing tool

**Super Tool**:
A **Map Tool** that manages other tools. **Plugins** is the built-in super tool. It can have its own **Map Button** and always remains available through **Menu** so someone can re-enable a tool.

**Map Button**:
A shortcut on the map that opens a **Map Tool**. On the web, **On map** adds a button and **Menu only** keeps the tool accessible through **Menu**. The **Enabled** switch in **Plugins** controls whether the tool is available in the **Workspace**.
_Avoid_: Shortcut order

**Tool Panel**:
The controls and results that appear over the map when a **Map Tool** opens. On a phone the panel appears at the bottom. Closing the panel can leave a **Layer** visible.
_Avoid_: Overlay when referring to controls

**Layer**:
A visual overlay, such as park connector lines or rainfall readings, whose visibility can be changed independently of whether its **Plugin** is enabled.
_Avoid_: Plugin

**Required Plugin Dependency**:
Another **Plugin** that a dependent **Plugin** needs to function.
_Avoid_: Required layer

**Optional Plugin Dependency**:
Another **Plugin** that adds functionality while the dependent **Plugin** remains usable without it.
_Avoid_: Optional dataset

**Plugin Capability**:
A specific function a **Plugin** offers to the **Workspace** or other **Plugins**, such as calculating directions.
_Avoid_: Permission

**Feature Action**:
An operation available for a selected map feature, such as adding a location as a **Waypoint**.
_Avoid_: Navigation tab

**Mapping Plugin**:
A **Plugin** that supplies the interactive map, its controls and the display of **Layers** in a **Workspace**.
_Avoid_: Basemap provider, map shell

**Routing Plugin**:
A **Plugin** that plans a journey and compares routes for a **Travel Mode**. On the web it also provides **Live Navigation**.
_Avoid_: Routing engine, mapping plugin

## Routing

**Live Navigation**:
Guidance along a selected route using the device’s changing location. The web app shows the next turn, remaining distance and estimated arrival while the tab is visible.

**Rerouting**:
Calculating a replacement route from the current location through the remaining **Waypoints** to the destination. During **Live Navigation**, the device performs this calculation.

**Travel Mode**:
The way someone travels, which determines which paths they may use.
_Avoid_: Routing profile

**Road Penalty**:
A positive distance multiplier used in Singapore planning. Exactly one applies to each eligible section. A cycling dismount uses the footpath multiplier. Otherwise connector evidence takes precedence over the underlying road type.
_Avoid_: Access permission, travel time

**Route Score**:
The sum of each eligible section’s length multiplied by its **Road Penalty**. Lower scores are better.
_Avoid_: Distance, travel time

**Waypoint**:
An intermediate stop a route must visit in the specified order.
_Avoid_: Turn, maneuver

**Alternative Tolerance**:
The maximum percentage by which an alternative’s **Route Score** may exceed the best eligible score.
_Avoid_: Detour limit

**On-device Routing**:
Route calculation performed on the user’s device, which may still require downloading map or network data.
_Avoid_: Offline routing

**Server Routing**:
Route calculation performed by AlwaysPCN’s servers at the user’s request.
_Avoid_: Automatic fallback

**Routing Graph**:
The network of connected paths, directions and travel restrictions used to calculate routes for each **Travel Mode**.
_Avoid_: Map layer, basemap

**Routing Attribute**:
A characteristic of a path that affects route calculation or display, such as park connector evidence or a dismount requirement.
_Avoid_: Road Penalty

## Data

**Dataset Version**:
An immutable snapshot of a dataset identified by content and accompanied by its source, dates and licence.
_Avoid_: Refresh, latest

**Publication**:
Making validated **Dataset Versions** available to the planner by switching the active **Release Manifest**.
_Avoid_: Retrieval, build

**Release Manifest**:
The file identifying the **Dataset Versions** that supply map layers, the place catalogue and the **Routing Graph**. The server reads `current.json` to select the active release.
_Avoid_: Refresh status

**Local Correction**:
A separately maintained, reviewed amendment to upstream information with evidence of its origin.
_Avoid_: Source edit

**Freshness Policy**:
The source-specific rules for warning about stale data and rejecting expired data. A successful check can confirm an unchanged source without extending its upstream expiry.
_Avoid_: Refresh schedule
