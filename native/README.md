# AlwaysPCN development clients

The Expo development client targets Android and iOS. MapLibre Native and the Google SDK require a custom binary. The admin console stays on web.

Use the same server and [Singapore data](../docs/network-operations.md) as the web planner. Both clients share search, access rules, the solver and [six road penalties](../docs/product-guide.md#road-penalties). The location button requests foreground permission. The app does not track a trip in the background.

## Run locally

Use Bun 1.4.5 and Node 22 or 24. Start the [web server](../README.md#run-locally) first. Provide the device with a reachable HTTPS origin such as `https://map.example.org`, with the app at `/`, API at `/api/` and WebSocket upgrades enabled for `/api/plugins`. Replace the sample host below. The client rejects a path, user credentials, query or fragment in the origin. Without an endpoint, only local landmarks and the basemap are independent of the server.

From the repository root, install both dependency trees. The shared TypeScript code imports packages from `web/`.

```sh
(cd web && bun install --frozen-lockfile)
cd native
bun install --frozen-lockfile
export EXPO_PUBLIC_API_URL=https://map.example.org
bunx tsc
bun test
bunx expo export --platform all
```

## Install a development build

`bunx tsc` checks the app and parity tests against the shared contracts. Export checks the JavaScript bundles. For a development binary, run `bunx expo prebuild --no-install` from `native/` with the same environment.

Run `bunx expo run:android --device` with JDK 17, Android SDK and a connected device or emulator. On macOS with Xcode, signing configured and CocoaPods installed, run `pod install` inside the generated ios directory and `bunx expo run:ios --device` from native. For subsequent JS changes use `bunx expo start --dev-client`. Regenerate native projects and rebuild when changing config plugins or native dependencies. Keep generated projects out of source control.

## Optional Google sign-in

Configure [web accounts](../web/accounts.md) first. Register Android package `sg.alwayspcn.app` and the signing certificate fingerprint, plus the matching iOS bundle identifier, in the same Google project as the server. Set `EXPO_PUBLIC_GOOGLE_IOS_ID` to the public iOS client identifier before prebuild and bundling. The plugin derives the callback scheme. Never put client secrets, database URLs or admin credentials in the app. The SDK obtains its public audience at runtime from the application session endpoint. Better Auth verifies the identity token server-side and issues a signed application session. The app binds this session to its API URL in SecureStore and sends it as a bearer token. Logout attempts remote invalidation, device deletion and Google SDK sign-out. An offline logout cannot confirm remote revocation.

## Contracts

The configured workspace and dataset plugins live in App.tsx. The shell checks the shared catalogue, platform, dependencies, dataset declarations and access flags before connecting contributions through DatasetPlugin. Mapping owns MapLibre, Sketch and place actions. Routing uses the same graph decoder and solver as web, with Expo SHA-256. Trip stops stay local unless the user enables server calculation and presses Calculate on server. A pending flag survives process loss without recording stops. Revoking permission returns the planner to local execution. Server failure never silently switches modes. Local planning stores the selected public graph in the device cache, subject to OS eviction. A network failure before the response permits reuse after a fresh digest, schema and expiry check. Rejection or invalid data clears the cache. Map links share only centre and zoom via the device share sheet. Tile requests can disclose the area viewed.

## Singapore verification

See [current checks](../docs/upgrade-verification.md) for the test run and outstanding device work. Test a trip on a phone on each OS before release. Check search, location denial, taps, route changes, route details, all six sliders, permission revocation, cache expiry and memory during the first graph download. Exercise large text, keyboard dismissal, sheet resizing and screen readers.

Also verify shared view links, Android Back, sign-in cancellation, relaunch, account changes and offline logout. Test that disabling the routing plugin removes Directions and that logout clears account-only layers.
