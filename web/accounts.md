# Accounts and plugins

The [web server](../README.md#run-locally) starts in guest mode with the map, layers and directions available. Sign-in adds workspace sync and access to eligible plugins. **Menu → Account** reports when sign-in is unavailable.

## Optional Google sign-in

Set these values in the server environment or an ignored `web/.env.local` file. Keep credentials out of the repository and client builds.

| Server variable | Value |
| --- | --- |
| `APCN_URL` | The public origin, such as `https://map.example.org`. Only loopback development may use HTTP. Omit paths, credentials, queries and fragments. |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Credentials of the Google web client. |
| `BETTER_AUTH_SECRET` | Stable random secret. Generate at least 32 random bytes. |
| `APCN_AUTH_DATABASE_URL` | PostgreSQL connection URI for a dedicated account database. The app creates its tables at startup. Better Auth manages its own schema. |
| `APCN_ADMIN_IDS` | Optional comma-separated internal user IDs. Verify the account owner before granting access. Restart after changes. |

Register `https://map.example.org/api/auth/callback/google` as the Google redirect URI for that example origin. For a local test at `http://localhost:3000`, use `http://localhost:3000/api/auth/callback/google` and open the same origin in the browser. The popup returns to `/auth-return`. Preserve Origin, Cookie and Set-Cookie headers and WebSocket upgrades at the HTTPS endpoint.

The server verifies sessions on protected requests. A browser uses a session cookie. An [installed client](../native/README.md#optional-google-sign-in) exchanges its identity token at `/api/auth/installed` and stores its own signed session. Sessions last a day. Mutations require a matching Origin. Logout clears the current browser view, notifies other tabs and returns to a guest map.

## Workspace sync

`GET /api/workspace` initializes the account from guest defaults on first access. `PUT /api/workspace` replaces the enabled plugin IDs, map buttons (`pins`) and plugin preferences for the signed-in user. Both methods require `X-Account` with the current user ID from `GET /api/session`. A missing or mismatched ID returns 403. The app stores one row per account in `account_workspaces`.

On the web, open **Menu → Plugins** to enable tools and choose up to two **On map** buttons. **Menu only** puts a tool directly in **Menu**. Each tool exposes the same choice in [its own panel](../docs/product-guide.md#choose-your-map-tools). The built-in **Plugins** tool can be included in `pins` and always remains available in **Menu**. The installed client exposes tools through its own controls.

Map style, layer visibility, opacity, order and selected groups are account preferences. Stops, route results, road penalties and server calculation consent are outside the workspace document. Road penalties and consent are device settings and can therefore persist on a shared device after logout.

Reload or sign in again to pick up changes from another device. Clients have no offline write queue. Concurrent writes from two devices can overwrite each other.

## Plugin availability

Register a plugin and its audience in [catalog.ts](catalog.ts), its web and native contributions in [guest.ts](guest.ts) and [App.tsx](../native/App.tsx), and server resources in [handlers.ts](handlers.ts). The shell checks declarations, including versions, required dependencies, dataset access and device permissions. Each contribution releases its UI and listeners when unmounted.

Admins can expand **Plugin settings** beneath a tool in [Plugins](http://127.0.0.1:3000/#plugins) to change availability and guest defaults. The workspace stays mounted. Mandatory guest plugins keep their membership when suspended. `POST /api/plugins` requires an administrator and matching origin. Each change is recorded in `plugin_audit`. Run one server process. It restores flags on startup and publishes changes over WebSocket at `/api/plugins`. A GET also returns current flags.

## Checks

From `web/` run `bun test auth.test.ts workspace.test.ts` and `uv run mapping/browser.py` after [installing Chromium](../README.md#development). The session tests use in-memory credentials and verify the Google callback and denial flow. Configure `APCN_TEST_DATABASE` as a disposable PostgreSQL database name along with `PGHOST`, `PGPORT` and `PGUSER` for the concurrency test. A real Google sign-in needs configured clients.
