# Deploy AlwaysPCN on Coolify

The [Compose file](../compose.yaml) builds one `web` service. It serves the planner and API, includes the Singapore starter data and provides the Python refresh command. Use a [standalone PostgreSQL resource](https://coolify.io/docs/databases) for accounts and workspace sync.

## Connect the app and database

1. Start PostgreSQL on the same Coolify server and destination as the app. Use a dedicated database and a login that can create and update its tables. Keep PostgreSQL private and save its **Internal URL**.
2. Create an application from this Git repository. Select **Docker Compose**, set **Base Directory** to `/` and **Docker Compose Location** to `/compose.yaml`. The [Dockerfile](../Dockerfile) uses files from the web, data and pipelines directories.
3. Under **Advanced → Docker Compose**, enable **Connect to predefined network**. This lets `web` resolve the database hostname from the Internal URL. Keep the original hostname and port. See [Coolify networking](https://coolify.io/docs/applications/builds/docker-compose#compose-networking).
4. Point a dedicated hostname at the server. Route HTTPS to `web` on container port `3000`, with no path prefix. In a single domain field, use `https://map.example.org:3000`. Visitors open `https://map.example.org`. The proxy must forward WebSocket upgrades at `/api/plugins`.

## Configure accounts

Google authenticates the user. [Better Auth](https://better-auth.com/docs/authentication/google) runs inside AlwaysPCN and manages the resulting session. Create a Google OAuth client of type **Web application** and register `https://map.example.org/api/auth/callback/google` as an authorized redirect URI, substituting your public hostname.

In Coolify, open the application's [Environment Variables](https://coolify.io/docs/applications/configuration/environment-variables) and set these five values for production. Select **Not available during build** and **Available in the container** for each. Compose can build the image with an empty build environment.

| Variable | Value |
| --- | --- |
| `APCN_AUTH_DATABASE_URL` | Internal PostgreSQL URL for the dedicated account database |
| `APCN_URL` | Public origin, for example `https://map.example.org` |
| `GOOGLE_CLIENT_ID` | Public identifier of the Google OAuth web client |
| `GOOGLE_CLIENT_SECRET` | Private secret issued by Google for the same client |
| `BETTER_AUTH_SECRET` | Separate [application secret](https://better-auth.com/docs/installation#set-environment-variables) for Better Auth. Generate once with `openssl rand -hex 32` and keep it stable across deployments. |

The Compose file sets `APCN_REQUIRE_ACCOUNTS=true` so the server checks the five settings at startup. If any are missing, it lists their names and exits. Check their production values and runtime scope in Coolify. Once the server starts, visitors can plan routes as guests or sign in to sync their workspace. See [Accounts](../web/accounts.md) for optional administrator access.

Select **Deploy**. The app creates its tables at startup. Check that `/api/session` returns HTTP 200 with `"google": true` and an `authOrigin` that matches the browser's `location.origin`. Then sign in and confirm a workspace change survives a reload. Use one web replica so live plugin settings reach every connected client.

If the account dialog reports a different site or `POST /api/auth/sign-in/social` returns an empty 403, check the production `APCN_URL` for an old hostname, an extra `www` or the container port. For example, a Coolify route of `https://map.example.org:3000` needs `APCN_URL=https://map.example.org`. Update the authorized redirect URI in Google to match the public origin plus `/api/auth/callback/google`, then redeploy. Preserve the browser's `Origin` header through the proxy. The app rejects mismatches before it opens Google.

If Google reports `redirect_uri_mismatch`, open [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients) and select the web client with the same ID as `audience` in `/api/session`. Under **Authorized redirect URIs**, save the exact `redirect_uri` from the error, with no trailing slash. **Authorized JavaScript origins** is a separate setting. [Google may take a few minutes to several hours](https://support.google.com/cloud/answer/15549257) to apply the change.

## Mobile downloads

Set the optional `APCN_IOS_APP_URL` and `APCN_ANDROID_APP_URL` runtime variables independently to public HTTPS store listings or download pages. Restart the web service after a change. The server includes these links in the public web bundle at startup, so use permanent public URLs without secrets. A missing, malformed, non-HTTPS or credentialed URL leaves that platform marked **Not yet available**. Open **Menu → Mobile apps** or share `https://map.example.org/#apps` with your own hostname to check the result.

## Keep the map current

The Compose volume at `/app/.temp/network` stores refreshed datasets across deployments. Leave `APCN_NETWORK_DIR` unset so the app can use the bundled data until the first successful refresh.

Add one [scheduled task](https://coolify.io/docs/applications/operations/scheduled-tasks) for `web`. Run `python /app/pipelines/sync.py` with a 3600-second timeout. Use `15 19 * * *` on a UTC server or `15 3 * * *` on a Singapore-time server. Choose **Execute now** and check the task output for errors. Follow [network operations](network-operations.md) for expiry, disk usage and rollback.
