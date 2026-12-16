# AlwaysPCN development clients

The Expo development client targets Android and iOS. MapLibre Native and the Google SDK require a custom binary. The admin console stays on web.

## Run locally

Use Node 22 and Bun. Install dependencies in both projects. Use an HTTPS origin reachable by the device for the existing application server, including any proxy prefix and a trailing slash. The proxy must forward WebSocket upgrades for plugin availability. Follow [the web account setup](../web/accounts.md) and publish the [Lornie trial](../web/routing/README.md) before testing the corresponding workflows. Without an API origin, only the basemap and local landmarks can be used independently.
A native client does not share a browser’s code-server login cookie. Use an approved HTTPS test endpoint that returns application responses to the device. Keep the editor private. Never embed editor credentials in a build.

```sh
cd web
bun install --frozen-lockfile
cd ../native
bun install --frozen-lockfile
export EXPO_PUBLIC_API_URL=https://example.org/alwayspcn/
bunx tsc
bun test parity.test.ts
bunx expo prebuild --no-install
bunx expo export --platform all
```

Run `bunx expo run:android --device` with JDK 17, Android SDK and a connected device or emulator. On macOS with Xcode, signing configured and CocoaPods installed, run `pod install` inside the generated ios directory and `bunx expo run:ios --device` from native. For subsequent JS changes use `bunx expo start --dev-client`. Regenerate native projects and rebuild when changing config plugins or native dependencies. Keep generated projects out of source control.

Register Android package `sg.alwayspcn.app` and the signing certificate fingerprint, plus the matching iOS bundle identifier, in the same Google project as the server. Set `EXPO_PUBLIC_GOOGLE_IOS_ID` to the public iOS client identifier before prebuild and bundling. The plugin derives the callback scheme. Never put client secrets, database URLs or admin credentials in the app. The SDK obtains its public audience at runtime from the application session endpoint. Better Auth verifies the identity token server-side and issues a signed application session. The app binds this session to its API URL in SecureStore and sends it as a bearer token. Logout attempts remote invalidation, device deletion and Google SDK sign-out. An offline logout cannot confirm remote revocation.

## Contracts

The configured workspace and dataset plugins live in App.tsx. The shell checks the shared catalogue, platform, dependencies, dataset declarations and access flags before connecting contributions through DatasetPlugin. Mapping owns MapLibre, Sketch and place actions. Routing uses the same graph decoder and solver as web, with Expo SHA-256. Stop coordinates stay local unless a user saves them or enables server calculation explicitly. A pending flag survives process loss without recording stops. Revoking permission returns the planner to local execution. Server failure never silently switches modes. Local planning stores the public NParks graph in the device cache, subject to OS eviction. A network failure before the response permits reuse after a fresh digest, schema and expiry check. Rejection or invalid data clears the cache. Map links share only centre and zoom via the device share sheet. Tile requests can disclose the area viewed.

## Evidence and open checks

On Linux on 16 December 2026, both TypeScript projects passed. Eleven native parity tests passed. The web suite passed 30 tests before integrating ticket 29 with three database fixtures skipped. Expo SDK 54 generated both platform projects with MapLibre React Native 10.4.2. Android declared coarse and fine location and iOS declared when-in-use location. Hermes exports succeeded for both platforms at 2.08 MB on Android and 2.07 MB on iOS. These are JS bundles. No APK or iOS binary was compiled or launched here. No Android toolchain, Xcode, attached devices or registered Google clients were available.

Repeat on both platforms before calling ticket 26 verified.

1. Open the Singapore map, pan and zoom, inspect PCN status and credits, toggle layers, deny Locate, retry with approximate and precise permission, and check map position after sheet changes. Inspect native renderer warnings, font and tile loading, safe areas and screen-reader labels.
2. Search for Lornie trial endpoint, choose Directions and tap the origin. Compare walking and cycling against the Lornie example. Change ordered stops, mode, weights and tolerance. Interrupt a calculation and check that re-entry never auto-submits. Test server consent, revocation and connection loss.
3. Check narrow and wide navigation, pinned overflow in Plugins, Android Back and the sheet header swipe. Verify iOS edge gestures separately. The custom sheet supports dragging its header and an explicit close control. Native system edge transitions remain unverified.
4. Cancel and complete Google sign-in. Verify callback, relaunch, expiry, SecureStore deletion, offline logout and rejected token reuse. Check cross-device restoration of saved places, profiles, routes, layer settings and activation. Suspend Routing while open and verify both planner and Directions disappear. Inspect Weather after authorization and confirm it disappears on logout.
5. The [provider trial](../docs/research/gate.md) allows OpenFreeMap Light and Dark. Keep OSM classic raster and the Photon demo on web. Mobile search uses local landmarks. Verify attribution links while sheets are open, layer order, continuous weight changes, highlighted coverage, map sharing and offline graph reuse after restart. Foreground and background navigation require their own device validation. Coverage remains limited to the reviewed Lornie section. Do not use these builds for real navigation.

## Platform checks for prototype builds

Reviewed on 16 December 2026. [Apple’s App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) sections 4.8 and 5.1.1 require assessment of an equivalent privacy-preserving login alternative for Google primary account login, account deletion in app for apps offering account creation, privacy disclosures and consent. No exemption established. Block submission until demonstrated.

For [installed Google clients](https://developers.google.com/identity/protocols/oauth2/native-app), use external system browser authorization with PKCE and platform redirects. Never embed a client secret in a mobile build. Verify installed app callback handling, cancellation, token revocation and secure storage on actual builds.

[Android background location](https://developer.android.com/develop/sensors-and-location/location/permissions/background) depends on OS and target versions. On Android 11+ use Settings for all-the-time permission and preserve core workflows on denial. Approximate permission limits accuracy. Review [iOS location updates in the background](https://developer.apple.com/documentation/corelocation/handling-location-updates-in-the-background) and demonstrate app lifecycle, permission and battery behavior before release.
