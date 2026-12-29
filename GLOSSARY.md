# AlwaysPCN

AlwaysPCN is a customizable map for everyday journeys and discovery in Singapore.

## Language

**Park Connector Network (PCN)**:
Singapore’s network of park connectors. A route that favors the PCN can also include other eligible paths.
_Avoid_: PCN-only network for routing

**Workspace**:
The map view, enabled **Plugins**, navigation choices and **Layer** settings a person uses together.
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

**Layer**:
A visual overlay whose visibility can be changed independently of whether its **Plugin** is enabled.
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

**Saved Object**:
An item a person explicitly keeps in Saved, such as a route, place or **Routing Profile**. Disabling the associated **Plugin** preserves the item.
_Avoid_: Cached result

**Mapping Plugin**:
A **Plugin** that supplies the interactive map, its controls and the display of **Layers** in a **Workspace**.
_Avoid_: Basemap provider, map shell

**Routing Plugin**:
A **Plugin** that plans journeys and provides navigation for a **Travel Mode**.
_Avoid_: Routing engine, mapping plugin

## Routing

**Travel Mode**:
The way someone travels, which determines which paths they may use.
_Avoid_: Routing profile

**Routing Profile**:
A preset of preference slider weights used to rank routes eligible for a **Travel Mode**.
_Avoid_: Travel mode, hard exclusions

**Road Penalty**:
A positive distance multiplier used in Singapore planning. Exactly one applies to each eligible section. A cycling dismount uses the footpath multiplier. Otherwise connector evidence takes precedence over the underlying road type.
_Avoid_: Access permission, travel time

**Route Score**:
The cost of a complete candidate route under the selected preferences. Lower scores are better.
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
A characteristic of a path or crossing that can influence its **Route Score** contribution, such as shelter coverage.
_Avoid_: Preference weight

## Data

**Discovery Catalogue**:
An inventory of potential data sources and datasets, including their evaluation status and known limitations.
_Avoid_: Operational registry

**Operational Dataset**:
A dataset maintained by AlwaysPCN for an established product or research purpose.
_Avoid_: Catalogue entry

**Dataset Version**:
An immutable snapshot of a dataset with its own provenance and validation history.
_Avoid_: Refresh, latest

**Publication**:
Making a validated **Dataset Version** available to its intended consumers.
_Avoid_: Retrieval, build

**Quality Assessment**:
A qualitative account of the evidence, method and limitations behind a data transformation or attribute.
_Avoid_: Universal confidence score

**Local Correction**:
A separately maintained, reviewed amendment to upstream information with evidence of its origin.
_Avoid_: Source edit

**Lineage**:
The record of the exact input **Dataset Versions** and transformations that produced a particular **Dataset Version**.
_Avoid_: Planned dependencies

**Publication Group**:
A set of compatible **Dataset Versions** that consumers must receive together.
_Avoid_: Processing level

**Freshness Policy**:
The rules governing when an **Operational Dataset** is due for refresh and how long consumers may continue using its last valid version.
_Avoid_: Refresh schedule
