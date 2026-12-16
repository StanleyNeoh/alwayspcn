# Web accounts

The default server runs guest-only, without an identity database or Google credentials. The account menu explains when sign-in is unavailable. Never use production data in this prototype.

For Google sign-in, set these variables in the server environment or the ignored `web/.env.local` before starting `bun server.ts`.

- `APCN_URL` is the public application root, including any proxy prefix and trailing slash. Use HTTPS except for loopback development. For example, for `https://example.org/proxy/3000/`, register `https://example.org/proxy/3000/api/auth/callback/google` as the Google web client's authorized redirect URI. Preserve Origin, Cookie and Set-Cookie at the proxy.
- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for that client.
- Use a persistent random `BETTER_AUTH_SECRET` of at least 32 bytes. Keep it and the Google secret server-side.
- Set `APCN_AUTH_DATABASE_URL` to a dedicated PostgreSQL database. Better Auth runs schema migrations on configured startup. Start a single instance during migration.
- Optionally set `APCN_ADMIN_IDS` to comma-separated internal IDs from the signed-in Account menu. Verify the account owner before granting privileges and restart after changes.

Better Auth maps Google identities to internal user IDs. Sessions expire after a day. Use `sessions.protect(request, "admin", render)` or `"account"` for protected pages and APIs. Send same-origin mutation requests. Browser consumers use `showAccount(reason)` and `onAccountChange(listener)` from `account.ts`. The listener immediately receives the current identity (null while checking), then receives changes. Its return value is an unsubscribe function.

The app opens the stock workspace for everyone. Signing in keeps the active map in memory and never writes guest choices to an existing account. Saving customizations belongs to ticket 21. Logout clears the page, notifies other tabs and opens a fresh guest map. Session checks run on focus, page restoration and every 30 seconds while signed in.

Run `bun test auth.test.ts` for isolated sessions and Google redirect and denial checks. The test database and password fixture exist only in tests. Run `uv run mapping/browser.py` for browser workflows using local responses. A live Google consent round trip requires a configured test client.

## Plugin library

Open Plugins or follow `./#plugins` from Administration. The workspace provider stays mounted. Admins can suspend a contribution globally and independently choose whether guests receive it. Mandatory guest plugins retain their membership during suspension. Each accepted change appends a row to `plugin_audit` in the account database with the actor, timestamp, plugin ID and changed fields. Run one application server. It restores the flags in sequence on startup, pushes changes over a same-origin WebSocket and offers GET fallback at `./api/plugins`. Forward WebSocket upgrades at the proxy for immediate updates. POST requires an admin session and matching Origin.

Register metadata and resource audiences in `catalog.ts`, implementations in `guest.ts` and server resources in `handlers.ts`. Handlers name their owning plugin and the dataset they serve, including tiles. The server checks the owner, transitive requirements and resource audience on every request. Declare required plugin versions exactly. Optional dependencies never cause activation. Use `library.enable` and `library.disable` to present the complete approval plan. Use `library.active` to filter saved choices without deleting them. A workspace subscribes to contributions and returns a disposer per mount. Release listeners, temporary UI and data on disposal. The launcher calls `update` to change only affected mounts.

## Workspace choices

The authenticated application endpoint `./api/workspace` reads (GET) and replaces
(PUT) the current user's enabled IDs, ordered pins and plugin preferences. The
server initializes each account once from guest defaults. Clients keep absent,
suspended and unsupported entries in the document and apply the current
catalogue before mounting contributions. On small screens one account pin is
visible, with the remaining shortcuts inside Plugins. Desktop shows two.
Map style, visibility, opacity, supported layer order and source choices follow
the account. Routing execution stays on the device.

A client reads on sign-in or page load and serializes edits. Reopen the workspace
to retrieve edits made elsewhere. Concurrent edits to the same document can
overwrite one another. There is no offline queue. Logout discards client state.
The shell supplies scoped preferences and shortcut buttons to workspace providers.
The server's `accountDocuments(authPool)` stores JSON by authenticated account ID
and document key. Other account features should use separate keys and their own
authorization and validation.

Run `bun test workspace.test.ts` for session isolation. Set
`APCN_TEST_DATABASE` to an isolated PostgreSQL database name and configure
libpq connection variables including `PGUSER` to also exercise database writes
inside a temporary schema and rolled-back transaction.

## Saved

Mapping and Routing declare the `saved` permission. The shell supplies a
plugin-scoped Saved interface. Register each kind with a handler that validates
and reopens its payload. Call `save(kind, suggestedName, value)` on explicit user
action. Guests see the account prompt before any write. Routing stores weights
for a profile. A route also includes mode, ordered points and score tolerance.
Reopening restores planning inputs. Calculation is explicit, using the current
graph and the device's execution setting.

The client reloads Saved when opened or eligibility changes. Authenticated
`./api/saved` GET and PUT requests include the expected account ID. Each object
uses a separate `saved:<plugin>:<uuid>` document. Renaming keeps the ID and
duplicating creates a new one. The server checks current workspace choices and
plugin availability on reads and writes. Disabling a plugin retains its items.
