# AlwaysPCN documentation

Start with [Run locally](../README.md#run-locally) or the [planner guide](product-guide.md). The web app, workers, account callbacks and API share one origin. Local development uses [http://127.0.0.1:3000/](http://127.0.0.1:3000/).

## Maintained guides

| Question | Guide |
| --- | --- |
| How do I compare routes and adjust road penalties? | [Use the planner](product-guide.md) |
| How do I build for iOS and Android? | [Expo development clients](../native/README.md) |
| Where does the map come from? | [Map layers](../web/pcn/README.md), [starter data and credits](../data/README.md) |
| How does routing work? | [Routing contract](../web/routing/README.md), [graph construction](../pipelines/national.md) |
| How do I keep data current? | [Refresh, scheduling and rollback](network-operations.md) |
| How do I enable accounts and plugins? | [Accounts](../web/accounts.md), [rainfall](../web/weather/README.md) |
| How do I deploy the web app and connect PostgreSQL? | [Coolify with Docker Compose](coolify.md) |
| How do I run the optional dataset lab? | [PostGIS and Airflow](../pipelines/README.md), [Docker Compose](../ops/test/README.md), [admin console](../web/admin/README.md) |
| What has been tested? | [Verification and open checks](upgrade-verification.md) |
| Why was the planner redesigned? | [Baseline audit and requirements](upgrade-audit.md), [glossary](../GLOSSARY.md), [architecture decisions](adr/0009-implement-mapping-and-routing-as-plugins.md) |

## Breaking changes for development

The VS Code Server URL prefix belonged to the former editor environment. The app now runs at `/`. Use a dedicated HTTPS origin for external clients. Update the Google callback and rebuild mobile clients if the origin changes.

- The Singapore planner is the only app configuration. The server reads a published release from disk. Area switches, graph pins and direct PostGIS serving have been removed.
- The graph requires classed paths and the request requires six positive multipliers. Earlier preference formats, local settings and route profiles are not imported. The Saved API, duplicate account endpoints, demo routes, speech and background guidance have been retired. Read account identity from `/api/session` and send `X-Account` for [workspace sync](../web/accounts.md#workspace-sync). Start with fresh test accounts.
- An active release must separate street data from routing. For an obsolete local format, refresh into a new directory. Use a clean test database for the current PostGIS schema. No compatibility migration is provided.
- Versioned downloads of valid graphs remain available for attribution. Rollback uses the same verification and expiry rules as a fresh publication.

## Historical material

The [initial plans](initial-plan/singapore-map-handoff.md), [prototype gallery](prototype/README.md), [research notes](research/README.md) and [original backlog](../.scratch/alwayspcn/map.md) record earlier designs and results. Their screenshots, test counts and deployment choices describe the builds studied. Use the guides above for setup. [Greenfield policy](adr/0003-greenfield-breaking-changes.md) applies to this checkout.
