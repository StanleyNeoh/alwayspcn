# Local Lornie trial

Open **Plan route**, choose walking or cycling and use the Lornie example.
Alternatively select each endpoint on the map or pan with the keyboard and
use the map centre. Only **Calculate route** loads a graph. The browser sends
an empty graph query and computes locally. Closing the panel cancels the download
and releases the sketch. Reopening starts fresh.

The trial uses the [reviewed section](../../docs/research/gate.md) only.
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
