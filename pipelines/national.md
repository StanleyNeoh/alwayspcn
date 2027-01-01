# Building the Singapore routing graph

The [network refresh](../docs/network-operations.md) builds the graph from the BBBike OpenStreetMap extract. Run `uv run --python 3.12 pipelines/sync.py` from the project root. The [street display and place index](network/streets.py) use a separate country extract. Government and community overlays supply no routing links.

## From ways to links

1. The publisher checks the extract identity and timestamp. [Connector relations](network/streets.py) can add PCN evidence to a way. They cannot join ways or grant permission.
2. The [extractor](national.py) clips to the open rectangle 103.59–104.06° E and 1.22–1.475° N with a cut across the Causeway. It joins shared OSM nodes and separates bridge and tunnel interiors by mapped grade. Crossing lines and nearby endpoints alone never create a link.
3. Access, direction, barriers, opening hours and construction tags constrain each mode. On eligible footways a bicycle trip can include pushing. Because the solver does not track the incoming way at a turn, applicable turn restrictions exclude whole affected ways. This can eliminate legal journeys.
4. Each mode keeps its largest strongly connected component by point count. The publisher checks counts, distances and coverage for all path types. It produces a compressed, digest-addressed graph with snapshot, licence and expiry metadata.

## Compact format

A `routing.v1` graph for `singapore` requires `compact.xy` (longitude and latitude pairs), `compact.links` and `compact.pathTypes`. Each group of five link values gives the two zero-based point indices, approximate metres, flags and OSM way ID.

The optional `compact.names` dictionary maps retained OSM way IDs to a label of at most 120 characters. The extractor prefers `name:en`, then `name`, then `bridge:name`. Names supply navigation prompts and local map labels. They have no effect on eligible links or cost.

| Flag mask | Meaning |
| --- | --- |
| 1 and 2 | Walking forward and backward |
| 4 and 8 | Bicycle itinerary forward and backward |
| 16 | Positive park connector evidence |
| 32 | Dismount on a bicycle itinerary |
| Bits above 32 | `flags >> 6` indexes the base path type |

The base types are local road, cycling path, footpath, secondary road and major road. A cycling dismount uses the footpath multiplier. Otherwise connector evidence takes precedence over the base type. A missing PCN tag leaves connector coverage uncertain. See [requests, costs and privacy](../web/routing/README.md).

## Check a published graph

With the [app running](../README.md#run-locally) and the release still valid, use a second shell from the repository root.

```sh
mkdir -p .temp
curl -fsS http://127.0.0.1:3000/api/graph -o .temp/graph.json
uv run --python 3.12 web/routing/checks/national.py .temp/graph.json
bun web/routing/checks/pins.ts .temp/graph.json
```

The first check compares the best score for trips between graph nodes with an independent SciPy calculation. The second exercises geographic pins, including places near the boundary. Neither verifies current field conditions. See the [route checks](../docs/verification.md#route-checks) and [network tests](README.md#tests).
