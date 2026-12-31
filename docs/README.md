# AlwaysPCN documentation

[Run the planner](../README.md#run-locally) · [Plan a trip](product-guide.md) · [Deploy on Coolify](coolify.md)

## How the planner works

The web app and the Android and iOS clients share place search, routing and plugin rules. The Bun server serves the web app, map layers, place catalogue and routing graph from one origin. A guest can plan a trip using the bundled Singapore release. Google sign-in and workspace sync use a private PostgreSQL database.

The [refresh command](../pipelines/sync.py) checks seven public inputs and builds a versioned release on disk. The server reads the active release on each request. Map display and routing have separate sources and expiry checks. The client downloads the routing graph and calculates routes locally unless the user explicitly requests server calculation.

## Guides

| Task | Guide |
| --- | --- |
| Explore the map, compare routes or adjust road penalties | [Planner guide](product-guide.md) |
| Run Android and iOS development builds | [Native clients](../native/README.md) |
| Inspect map sources, credits and coverage | [Map layers](../web/pcn/README.md) and [starter data](../data/README.md) |
| Understand route calculation | [Routing API](../web/routing/README.md) and [graph construction](../pipelines/national.md) |
| Build, schedule, monitor or roll back a release | [Data pipeline](../pipelines/README.md) and [network operations](network-operations.md) |
| Configure Google sign-in, workspace sync and plugin controls | [Accounts](../web/accounts.md) and [rainfall](../web/weather/README.md) |
| Deploy the app with a private PostgreSQL database | [Coolify deployment](coolify.md) |
| Test the planner and check a release | [Verification](verification.md) |

See the [glossary](../GLOSSARY.md) and [architecture decisions](adr/) for the project's terminology and design principles.
