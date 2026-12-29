# Local routing trials

The [current planner](../../docs/product-guide.md) uses the [portable Singapore release](../../docs/network-operations.md). The instructions below cover the retained research fixtures. Use the trial area or the indicated database configuration for those experiments.

For arbitrary pins, see [Singapore planning](../../docs/prototype/README.md#choose-two-points-in-singapore) and the [engineering checks](../../docs/research/singapore.md). The examples below use earlier publications.

See the [northeast comparison](../../docs/prototype/README.md#northeast-review--ticket-32) for the expanded trial and separate publication setup.

Search for **Lornie trial endpoint**, select the local result and choose
**Directions** to start with the destination filled in. The trial limits
this action to the reviewed endpoint. Escape clears the sketch and returns
focus to Search places.


Open **Plan route**, choose walking or cycling and use the Lornie example.
Alternatively select each endpoint on the map or pan with the keyboard and
use the map centre. Only **Calculate route** loads a graph. The browser sends
an empty graph query and computes locally. Closing the panel cancels the download
and releases the sketch. Reopening clears endpoints and keeps session weights in memory.

Each graph uses only the [reviewed sections](../../docs/research/gate.md).
Graph publication omits closed or unauthorized directions. The solver projects
each endpoint onto the nearest mode-eligible segment within 30 m, splitting
its directed edges for this request. It never connects distinct levels based on
proximity. Distances exclude any gap to the selected point. Duration assumes
80 m/min walking and 250 m/min cycling. These are trial settings. There is no
live closure feed or field verification.

On connection failure before a response, the browser can reuse the last
permitted NParks graph after checking its digest, schema and expiry. An HTTP
rejection or invalid graph clears that copy. Only graph data is cached by
Routing. A reload never initializes the graph automatically.

## Route preferences

Neutral starts at zero. Prefer PCN sets the park connector slider to +1.
Negative values discourage a connector without excluding it. The trial has
one known connector and no parallel option, so the geometry cannot change
there. Highlight PCN marks the known sections in yellow. Coverage uses the
full route distance, with unknown metres reported separately.

Following the [linear benchmark](../../docs/research/routing.md), each edge
scores its length times `1 - clamp(sum, -1.5, 1.5) / 2`. Sum only signed
weights in [-1, 1] for attributes known to be present. The cap keeps even
overlapping rewards positive (at least 25% of length). Apply the published
attribute defaults unless a segment overrides them, including explicit
null for unknown evidence. Omit unavailable attributes without changing
the session weights. Only PCN has reviewed trial data. A second attribute
(shelter) and alternative paths appear only in synthetic solver tests.

## Comparing routes

Score tolerance starts at 20% in the planner and is independent of profile
weights. Zero allows tied optima. The solver considers simple paths in
ascending score order, breaking ties by discovery order. Keep the first
optimum and up to two more within the inclusive score limit, regardless of
distance. A path duplicates a displayed route if they share at least 80% of
the shorter distance. Count shared node pairs in either direction after
snapping. In the synthetic 100 m fork test, 85 m shared leaves only 15 m of
variation, while 75 m shared allows a quarter of the route to change. The
80% midpoint is provisional pending review on real branched networks.

This search supports small reviewed graphs and fixtures. A multi-leg queue above 128 pending paths fails explicitly to bound repeated forks. Enumerating
simple paths can take exponential space on dense graphs. Revisit the search
before extending coverage.

## Calculation and recovery

The routing plugin calls `execute(read, input, signal, progress, server)`.
Guests and signed-in users share the browser's routing choice. Account
preferences never transfer it. Selecting the server sends stops, mode,
weights and tolerance in JSON via POST to the graph handler only after
checking device consent. The handler requires explicit `serverConsent`,
checks the same publication as GET, and returns routes and attribution
without graph data. The trial accepts up to 32 intermediate stops on
the server. Do not record request or response bodies in proxy logs,
traces or analytics. The handler stores neither.

An unfinished local attempt leaves an opaque marker alongside the graph
cache when browser storage is available. Reopening the planner offers
recovery without retaining stops. Both modes wait for a deliberate
calculation and never fail over to each other.

## Foreground progress

Start navigation on the selected result. The shell supplies geolocation to
plugins declaring location access. The browser adapter stops its watch when
hidden, on exit and on plugin removal. It keeps the route, graph version and
attribution available during network loss. It stores no location history.

Reuse `journey(route, mode).update(input)` on other clients. Send fixes as
longitude/latitude, accuracy in metres, heading in degrees clockwise from
north or null, and timestamps in milliseconds. Send "lost" on a timeout or
"denied" on permission failure. The adapter handles stale timestamps and a
15-second silence. Matching uses the solver's local projection. The 20 m
accuracy limit, minimum 5 m movement and second-fix check for jumps or gaps
are trial heuristics awaiting device testing. Ambiguous retracing may pause
progress until direction is available.

Pass each integrity-checked graph publication to the same journey. The
browser checks at start, on reconnect, on returning to the foreground and
every 15 seconds while visible. The fixed Lornie review removes directed
edges on closure. Original node pairs survive snapping and server calculation,
so loss of eligibility for the selected mode stops guidance even on a partial
edge. A new publication can populate the cache for later calculations.
The active route stays pinned. This checks published changes only. There is
no real-time closure feed or guarantee of offline updates.

## Automatic rerouting

Use `recovery(route, request, calculate, render, pinned)` for live navigation.
Feed its update method the same events as journey. Three accurate off-route
observations spanning at least eight seconds, with at most ten seconds between
fixes, trigger one attempt. These thresholds need field validation. A return
to tracking arms another attempt. A verified withdrawal interrupts guidance
immediately and can trigger a new calculation even during an existing attempt.
Without a usable position it waits for GPS. Render receives replacement routes
with fresh progress so clients can reset directions.

The callback receives a request from the current fix through the remaining
ordered stops. For on-device routing supply the original graph as pinned and
solve on the callback's graph, which retains trip costs and excludes withdrawn
edges for the rest of the journey. For server routing omit pinned and recheck
device consent on every request. The server serves only the current version.
If it changed, recovery rejects the result and the traveller must start a new
plan. Neither calculation method automatically switches to the other.

## Connected research build

Routing data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Launch the trial](../../docs/prototype/README.md) with the reviewed graph digest. GET ./api/graph?version= followed by the digest downloads the machine-readable publication. The planner pins local, cached and opt-in server results to the configured version and disables navigation for this source. The build exposes ALWAYSPCN_PUBLIC_* to the browser. Keep secrets outside that prefix.

For more than 1,024 eligible directed edges, Dijkstra minimizes each ordered leg. Single-leg searches also switch to Dijkstra when enumeration exceeds 128 pending paths. For alternatives, retry with the winning edges costing 1.5, 2 and 4 times as much. Rescore candidates with the original preferences before applying tolerance and overlap limits. These extra candidates are heuristic and may omit valid alternatives. See [measurements and limitations](../../docs/research/connected.md).
