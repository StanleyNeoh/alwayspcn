# Singapore routing

[Start the map](../../README.md#run-locally) and try **Plan route → Gardens by the Bay → East Coast Park**. The [planner guide](../../docs/product-guide.md) covers travel modes, waypoints and road penalties. The [graph builder](../../pipelines/national.md) creates the current network from OpenStreetMap independently of the map overlays.

## Calculation

Both clients use the same [solver](solve.ts). A request has a start, an end, at most 32 ordered waypoints, a travel mode and six [road penalties](penalties.ts). The planner uses 20% alternative tolerance. The cost of a leg is the sum of eligible metres times the multiplier for each traversed section.

1. Match each stop to the nearest mode-eligible link within 250 m. Split links at matched positions, respecting direction. Consecutive stops cannot match the same point. The approach to a matched stop is excluded from route distance and time.
2. Calculate the lowest-cost path for each leg. Search again with temporary multipliers of 1.2×, 1.5× and 2× on reused sections. The first pass looks for nearby alternatives that share part of the best route. Rank candidates by their original cost. Keep at most three routes within tolerance and reject candidates sharing at least 80% of the shorter route with a previous result.
3. Use 80 m/min for walking and pushing a bike, and 250 m/min for riding. Connector coverage uses the full route as the denominator. An unmarked section has unknown connector status. The result shows **PCN data unavailable** if every section is unknown.

Adjusting the multipliers cannot open a restricted path. There is no real-time closure feed. Verify conditions and signs on the route.

## Live navigation on the web

**Start navigation** follows the selected suggestion. [The navigation controller](navigation.ts) owns a single trip. It reserves the device worker, prepares the same verified graph version and opens a [foreground location watch](live-location.ts) through the routing plugin’s location permission. It pauses the watch and releases the optional screen wake lock while hidden. Arrival, denial, closing the tool and leaving the page stop the watch. The browser can offer muted-by-default [spoken cues](voice.ts) through a local English voice.

The routing plugin starts the optional [compass service](../compass.ts) directly from that tap so the browser can [request permission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static) during user activation. **Facing** uses a north-referenced heading adjusted for screen rotation. **Moving** uses the course from a location fix when a compass reading is unavailable. Turning in place updates only the camera, marker and direction label. The service pauses while hidden and stops with the location watch.

Mapping owns the camera and gestures. Pan, zoom, tilt, rotation and the north button suspend following until **Recenter** restores the current position, heading, level pitch and navigation zoom. A reroute refits the route in **Overview** and preserves a manually adjusted view.

[Guidance](guidance.ts) projects each usable fix onto the current leg, favouring continuous progress at crossings. Cumulative distances and walking or cycling time determine the next cue, remaining distance and estimated arrival. The solver supplies ordered stop distances, mode-eligible junctions and optional way names. Turns use the change in bearing on either side of a junction. Position uncertainty over 50 m and fixes 30 seconds old suspend guidance. Arrival requires proximity to the matched stop and uncertainty of at most 30 m.

An off-route distance over the larger of 32 m and 1.4 times reported uncertainty prompts a check. Sustained deviation can trigger a new least-cost route after three seconds. Automatic retries need 25 seconds and 35 m of movement. **Reroute now** lets a user retry sooner. The [worker](plan.worker.ts) keeps the original mode, penalties, remaining stops and destination, and skips alternative searches. The planner still holds the original selected suggestion when navigation ends.

The [tracking view](../mapping/tracking.ts) replaces online tiles, glyphs and viewport queries with [nearby paths](local-streets.ts) from the same graph before following the first fix. Only the preparation step can fetch the public graph. Live map and reroute jobs have no network reader, even after an opt-in server calculation. The mapping plugin restores the planning camera before reconnecting its online sources. No location history is persisted.

## Device and server

Calculation runs locally by default, in a browser worker on the web. The host supplies a graph reader. `GET /api/graph?compress=gzip` retrieves a JSON envelope with a SHA-256 version and payload. Clients verify the payload, schema, source, licence, expiry and classes. They cache graph data without storing the trip. A subsequent GET can add `known=<digest>`. Status 204 confirms the cached graph is current.

A network failure before a response permits reuse of an unexpired verified graph. A rejection, invalid graph or expiry prevents reuse. A failed local calculation never submits a trip. The **Download graph** action uses `GET /api/graph?version=<digest>` for a valid retained publication. A download cannot select the graph used by the server for new trips.

**Route settings → Calculation → Calculate on server** enables explicit submission. The client checks device permission again before sending. Each `POST /api/graph` requires `Content-Type: application/json` and explicit consent. Coordinates in the API are `[longitude, latitude]`. The search fields accept latitude first.

```json
{
  "origin": [103.8636, 1.2816],
  "destination": [103.9126, 1.3008],
  "waypoints": [],
  "mode": "cycling",
  "penalties": {
    "pcn": 0.5,
    "cycling_path": 1,
    "footpath": 3,
    "road_local": 2.5,
    "road_secondary": 2.2,
    "road_major": 2.5
  },
  "tolerance": 20,
  "serverConsent": true
}
```

Each penalty must be 0.10–5.00 in 0.05 steps. The API accepts `walking` or `cycling`. Optional `tolerance` is 0–100 percent and defaults to zero. The server rejects malformed requests with 400 and missing consent with 403. An unreachable route returns 422, with a zero-based `unreachablePin` index when a stop cannot be matched. A missing or expired graph returns 503.

## Verification

In `web/` run `bun test routing` and `uv run routing/browser.py` with Chromium installed. [Verification](../../docs/verification.md#route-checks) includes real graph comparisons for device, server and an independent shortest-path calculation.
