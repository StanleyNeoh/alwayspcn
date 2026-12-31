# Deploy AlwaysPCN on Coolify

The [Compose file](../compose.yaml) builds one `web` service. It serves the planner and API, includes the Singapore starter data and provides the Python refresh command. Use a [standalone PostgreSQL resource](https://coolify.io/docs/databases) for accounts and workspace sync.

## Connect the app and database

1. Start PostgreSQL on the same Coolify server and destination as the app. Use a dedicated database and a login that can create and update its tables. Keep PostgreSQL private and save its **Internal URL**.
2. Create an application from this Git repository. Select **Docker Compose**, set **Base Directory** to `/` and **Docker Compose Location** to `/compose.yaml`. The [Dockerfile](../Dockerfile) uses files from the web, data and pipelines directories.
3. Under **Advanced → Docker Compose**, enable **Connect to predefined network**. This lets `web` resolve the database hostname from the Internal URL. Keep the original hostname and port. See [Coolify networking](https://coolify.io/docs/applications/builds/docker-compose#compose-networking).
4. Point a dedicated hostname at the server. Route HTTPS to `web` on container port `3000`, with no path prefix. In a single domain field, use `https://map.example.org:3000`. Visitors open `https://map.example.org`. The proxy must forward WebSocket upgrades at `/api/plugins`.

## Configure accounts

Set the following [runtime variables](https://coolify.io/docs/applications/configuration/environment-variables) in Coolify. Disable build-time access for secrets. Keep the same secret across deployments.

| Variable | Value |
| --- | --- |
| `APCN_AUTH_DATABASE_URL` | Internal PostgreSQL URL for the dedicated account database |
| `APCN_URL` | Public origin, for example `https://map.example.org` |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | Secret for that client |
| `BETTER_AUTH_SECRET` | Generate once with `openssl rand -hex 32` |

Register `https://map.example.org/api/auth/callback/google` with the Google client, substituting your own hostname. Both Google credentials are required to activate PostgreSQL storage. See [Accounts](../web/accounts.md) for optional administrator access.

Select **Deploy**. The app creates its tables at startup. Check that `/api/session` returns HTTP 200 with `"google": true`, then sign in and confirm a workspace change survives a reload. Use one web replica so live plugin settings reach every connected client.

## Keep the map current

The Compose volume at `/app/.temp/network` stores refreshed datasets across deployments. Leave `APCN_NETWORK_DIR` unset so the app can use the bundled data until the first successful refresh.

Add one [scheduled task](https://coolify.io/docs/applications/operations/scheduled-tasks) for `web`. Run `python /app/pipelines/sync.py` with a 3600-second timeout. Use `15 19 * * *` on a UTC server or `15 3 * * *` on a Singapore-time server. Choose **Execute now** and check the task output for errors. Follow [network operations](network-operations.md) for expiry, disk usage and rollback.
