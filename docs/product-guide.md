# AlwaysPCN product guide

Use AlwaysPCN to plan a walk or cycle ride in Singapore, compare park connector coverage and inspect proposed paths. This guide covers the Singapore web planner on desktop and mobile.

[Plan a trip](#plan-a-trip) · [Compare routes](#compare-routes) · [Inspect connectors](#inspect-connectors) · [Save and share](#save-and-share) · [Troubleshooting](#troubleshooting)

## Plan a trip

Open `/proxy/3002/` on the configured code-server host, or [open the local planner](http://127.0.0.1:3002/) if it runs on your computer. If you need to start the service, follow the [setup instructions](../README.md#run-locally).

1. **Find the area.** Drag the map and zoom in until you can see the paths. **Locate me** requests permission to show your location. You can choose both stops manually without granting it.
2. **Choose two points.** Open **Plan route**, tap the start, then the destination. The numbers on the map match the order in the panel. You can also use **Search places**, choose a result and select **Directions** to fill in the destination.
3. **Choose a travel mode.** Select **Walking** or **Cycling**, then **Calculate route**. Allow time for the first download, about 11 MB.
4. **Check both ends.** The result reports how far each pin lies from the path used. The route covers the path between those mapped positions. Check the approach from each pin separately, especially near fences, canals and bridges.

On a phone, use **Collapse** to see more of the map, **Restore** to return to the panel or **Expand** to read the details. Scroll within the panel to reach preferences and data credits.

<img src="prototype/singapore-mobile.png" width="320" alt="Phone planner showing numbered stops, three cycling options, connector coverage and the distance to walk a bike">

### Try a short trip

Search for **Marina Barrage**, select the local result and choose **Directions**. Tap near **Gardens by the Bay** for your start. Calculate a walk, then switch to cycling and calculate again.

Using the two local landmark coordinates on the December 2026 graph, the neutral walk was about **970 m**. Cycling with **Prefer riding** took about **2.23 km**. The planner found a different starting path for cycling. Your results will vary with the pins you choose. Compare the offsets before deciding whether either option works.

### Change the stops

| Goal | Action |
| --- | --- |
| Move a pin | Select **Start**, **End** or a numbered waypoint in the panel, then tap its new position. |
| Place a precise stop | Select the stop, centre the map on the path and choose **Use map centre**. |
| Visit another place | Choose **Add waypoint** and tap the map. You can add up to 32 intermediate stops. |
| Change the visit order | Use **Move up**, **Move down** or **Remove** beside a waypoint. |
| Reverse the trip | Choose **Swap**. A one-way path can change the return route. |
| Start again | Choose **Clear** and pick new points. |

Calculate again after changing stops, travel mode or preferences.

## Compare routes

Select a route in the results to see its line and details. Compare the options for the same trip and settings. A **lower score** means a closer match to your preferences. The score is separate from distance and estimated time.

| If you want to… | Choose |
| --- | --- |
| Find the shortest mapped trip | **Neutral** and, for cycling, turn off **Prefer riding**. |
| Spend more of the trip on marked connectors | **Prefer PCN**. This can add distance and still use streets between connectors. |
| Reduce time spent pushing a bike | **Prefer riding**, on by default for new cycling trips. A longer route may include fewer dismounts. |
| Fine-tune the trade-off | Open **Adjust route preferences** and move **Park connectors** towards **Avoid** or **Prefer**. |
| See more alternatives | Increase **Score tolerance** and recalculate. This allows higher-scoring options when available. |

For example, [one Jurong East to Marina Bay comparison](research/singapore.md#results) gave a 16.2 km cycling trip with 7.6 km of pushing. **Prefer riding** increased the trip to 20.4 km and reduced pushing to 0.8 km.

![Desktop route comparison with PCN percentages and start and end offsets](prototype/singapore-desktop.png)

- **Highlight PCN** shows sections identified as connectors in the routing data. The percentage is the share of total route distance with that evidence. **Unknown** means the data cannot establish connector status.
- **Show walk-bike sections** highlights places where the planner expects you to dismount. You may need to walk elsewhere too.
- **Download graph** retrieves the routing dataset used for the calculation. It contains the network for the area. Your trip is stored separately if you save it.

> [!WARNING]
> The Singapore planner has no live closure checks or turn-by-turn guidance. Confirm access, posted restrictions and diversions before travelling. A line on the map alone cannot establish that a path is open or suitable for cycling.

## Inspect connectors

Choose **Map style** at the top right. **Light** reduces detail, **Dark** changes the background and **Classic OSM** shows the standard OpenStreetMap view. The style changes the background only.

Close the planner to finish placing pins. Open **Park connectors** and choose a **Status** filter. The choices depend on which datasets the server has published.

| Filter | What it shows |
| --- | --- |
| **Default** | A broad view that includes connector lines whose status is uncertain. |
| **Existing** | Reviewed existing connectors, NParks mapped tracks and URA existing cycling paths. |
| **Planned** | Reviewed connector projects and URA planned cycling paths. |
| **Existing PCN** or **Planned PCN** | Only connector sections with reviewed project evidence. These are deliberately narrow views. |
| **Unverified** | Indicative routes without clear opening status. |
| **Conflicting** | Cycling lines that URA identifies as both existing and planned. |

Try **Existing PCN** near Punggol, then switch to **Default**. Select a line to inspect its source, date and access details. Use **Project evidence** where available. If a section disappears under a filter, it may lack reviewed status. You can also toggle individual sources and adjust opacity to separate overlapping lines.

**Why the map and route can differ.** The overlay combines NParks and URA records. The planner uses a separate OpenStreetMap network with streets and paths between connectors. Changing a filter leaves the route calculation unchanged. A planned project alone cannot create a routing link. See [how overlapping sources are reviewed](research/pcn-status-sources.md).

## Save and share

Guest planning works without signing in. If the operator has [enabled accounts](../web/accounts.md), sign in to use these features.

- **Save route** stores the stops, travel mode, weights and tolerance. Open it from **Saved** and calculate again using the available network. The path can change after a data update.
- **Save profile** under **Adjust route preferences** keeps your preferences for another trip.
- **Saved** lets you reopen, rename or duplicate items. If something is missing, check that its plugin is enabled in **Plugins**.
- To inspect rainfall, enable **Weather** in **Plugins**, open **Rainfall** and select **Show Rainfall**. Tap a station to check its observation time. [Station readings](../web/weather/README.md) do not forecast conditions along a route.

To share a connector with someone who can access the same installation, select it and copy **Segment link**. After the data changes, an old link may show the area without selecting the original line.

## Privacy and connectivity

Local calculation is the default. The browser downloads the routing graph and may reuse a verified copy. A cached graph can help after a network interruption, but the app and map tiles still need to load.

- **Calculate on server** sends your stops and preferences to AlwaysPCN when you calculate. The choice persists on that device. Switch it off to resume local calculations.
- Saving a route sends its details to your account even when calculation is local.
- Local landmark search works as you type. **Search Photon** sends your query to an external search service. Use public landmarks and avoid private addresses.
- Map providers receive requests for the area you view.

## Troubleshooting

| What you see | What to try |
| --- | --- |
| Blank page or missing controls behind code-server | Open the full `/proxy/3002/` path with the final slash. Reload after a server restart. |
| Only northeast examples or a trial selector | The server is using an earlier publication. Follow [Enable Singapore routing](../README.md#enable-singapore-routing) and refresh the page. |
| Calculate is unavailable | Check that both **Start** and **End** have coordinates. |
| A stop must move within 250 m | Select the named stop and move it closer to an eligible path. Zoom in and check which side of the road or waterway you chose. |
| The route includes walking during cycling | Check **Show walk-bike sections**. Enable **Prefer riding** and calculate again. Some connections may still require walking. |
| The map loads but no connectors appear | Check visibility, **Status** and opacity. If the layer reports unavailable, the operator should check the [overlay publication](../web/pcn/README.md). |
| Graph unavailable, damaged or expired | Reconnect and retry. If the message persists, the operator should verify the selected file, version and review date against the [graph setup](../pipelines/national.md). |
| Sign-in unavailable | The default installation is guest-only. You can still search and plan routes. |

[Back to the README](../README.md) · [Coverage and limitations](research/singapore.md) · [Release status](research/release.md)
