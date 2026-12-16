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
