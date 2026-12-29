# AlwaysPCN development clients

The Expo development client targets Android and iOS. MapLibre Native and the Google SDK require a custom binary. The admin console stays on web.

Singapore planning is the default. Set an approved HTTPS API URL and use the current Singapore server. Choose From and To by typing a place or tapping the map. The six road penalties use the same multipliers and graph as the [web planner](../docs/product-guide.md). The location button uses foreground permission. There is no background navigation or Saved panel in this mode.

To reproduce a dated graph, set `EXPO_PUBLIC_AREA=singapore` and use its digest for `EXPO_PUBLIC_GRAPH`. Those graphs expose only the types supported by their flags. Use `EXPO_PUBLIC_AREA=trial` without a graph for the legacy navigation experiments. Rebuild the binary whenever the location configuration changes.

## Run locally

Use Node 22 or 24 and Bun. Confirm `node --version` works before invoking Expo. With the Bun fallback alone the export process lingered after writing artifacts. Install dependencies in both projects. Use an HTTPS origin reachable by the device for the existing application server, including any proxy prefix and a trailing slash. The proxy must forward WebSocket upgrades for plugin availability. Follow [the web account setup](../web/accounts.md) and publish the [Lornie trial](../web/routing/README.md) before testing the corresponding workflows. Without an API origin, only the basemap and local landmarks can be used independently.
A native client does not share a browser’s code-server login cookie. Use an approved HTTPS test endpoint that returns application responses to the device. Keep the editor private. Never embed editor credentials in a build.

```sh
cd web
bun install --frozen-lockfile
cd ../native
bun install --frozen-lockfile
export EXPO_PUBLIC_API_URL=https://example.org/alwayspcn/
export EXPO_PUBLIC_AREA=singapore
export EXPO_PUBLIC_GRAPH=current
bunx tsc
bun test
bunx expo prebuild --no-install
bunx expo export --platform all
```

Run `bunx expo run:android --device` with JDK 17, Android SDK and a connected device or emulator. On macOS with Xcode, signing configured and CocoaPods installed, run `pod install` inside the generated ios directory and `bunx expo run:ios --device` from native. For subsequent JS changes use `bunx expo start --dev-client`. Regenerate native projects and rebuild when changing config plugins or native dependencies. Keep generated projects out of source control.

Register Android package `sg.alwayspcn.app` and the signing certificate fingerprint, plus the matching iOS bundle identifier, in the same Google project as the server. Set `EXPO_PUBLIC_GOOGLE_IOS_ID` to the public iOS client identifier before prebuild and bundling. The plugin derives the callback scheme. Never put client secrets, database URLs or admin credentials in the app. The SDK obtains its public audience at runtime from the application session endpoint. Better Auth verifies the identity token server-side and issues a signed application session. The app binds this session to its API URL in SecureStore and sends it as a bearer token. Logout attempts remote invalidation, device deletion and Google SDK sign-out. An offline logout cannot confirm remote revocation.

## Contracts

The configured workspace and dataset plugins live in App.tsx. The shell checks the shared catalogue, platform, dependencies, dataset declarations and access flags before connecting contributions through DatasetPlugin. Mapping owns MapLibre, Sketch and place actions. Routing uses the same graph decoder and solver as web, with Expo SHA-256. In Singapore mode stops stay local unless the user enables server calculation and presses Calculate on server. A pending flag survives process loss without recording stops. Revoking permission returns the planner to local execution. Server failure never silently switches modes. Local planning stores the selected public graph in the device cache, subject to OS eviction. A network failure before the response permits reuse after a fresh digest, schema and expiry check. Rejection or invalid data clears the cache. Map links share only centre and zoom via the device share sheet. Tile requests can disclose the area viewed.

## Singapore verification

See [current checks](../docs/upgrade-verification.md) for the test run and outstanding device work. Test a trip on a phone on each OS before release. Check search, location denial, taps, route changes, route details, all six sliders, permission revocation, cache expiry and memory during the first graph download. Exercise large text, keyboard dismissal, sheet resizing and screen readers.

## Earlier trial evidence and open checks

For the Lornie and guided navigation checks below, build in trial mode. Historical observations apply to those builds only.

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

## Ticket 30 field protocol

**Open. Neither Android nor iOS has been field-tested.** First complete ticket 26 on both platforms. Rebuild development clients after adding TaskManager, Speech and background permissions. On 16 December 2026 Linux prebuild generated Android background location and location foreground service permissions, plus iOS location background mode and usage descriptions. Both Hermes exports succeeded. Simulated watches cover late registration, opt-out, suspension, denial and startup failure. These checks give no evidence about locked-screen delivery, voice playback or energy use.

Use a supervised Lornie trial with an independent observer. Do not rely on the prototype for directions. Record each platform separately with date, build commit, device, OS, battery settings, travel mode, duration, permission states, observed behavior and pass/fail. Omit coordinates, precise times of travel, traces, screenshots of positions and account identifiers.

| Check | Android | iOS |
| --- | --- | --- |
| Launch, foreground access and revocation | Unverified | Unverified |
| Lock, suspend, return, opt-out and teardown | Unverified | Unverified |
| Speech, GPS interruption, closures and reroute | Unverified | Unverified |
| Power use and privacy inspection | Unverified | Unverified |

1. Plan the Lornie example and choose Start navigation. Deny access, retry with approximate and precise location, check uncertain fixes and recenter. Lock or switch apps before opting in. Verify guidance pauses and waits for fresh fixes on return.
2. Cancel and deny Allow background guidance, then grant it. Check Android service notification or iOS location indicator. Repeat lock, app switch and return. Revoke background access and then all location access in Settings. Confirm foreground-only fallback or stopped tracking respectively. Repeat under battery saver and after force quit. A cold launch must discard the previous journey.
3. Exercise voice on, mute and unmute, including silent mode and locked screen. Record missing, repeated or late cues. Simulate GPS silence over 15 seconds and network interruption separately. Check stale fixes never trigger voice, fresh fixes restore progress and connectivity restores closure checks. In an isolated fixture withdraw an active edge and verify guidance stops. Test jitter and sustained deviation with a routable alternative and with no match. The limited trial graph may only demonstrate failure in the field.
4. Turn off background guidance, end navigation, close the sheet and suspend Routing in separate runs including during startup. Check speech stops and inspect OS location activity for orphan work. Compare equal-duration idle, foreground and locked runs with the same brightness and radios. Record elapsed minutes, start/end battery percentage, heat and OS energy report. Inspect storage, network and routine logs for location history.
5. Background access applies to one journey. End navigation explicitly even after reaching the destination. JS timers, callbacks and speech can be suspended by the OS. No journey reconstruction after process death is intended. The plugin asks the OS to unregister orphaned work at startup. Verify OS cleanup and task delivery on each build. Rerouting requires the matching graph locally even for a server-planned route. Only public graph refreshes are needed for closure checks. Recentring may disclose the viewed area through tile requests.

## Connected northeast planning

For the [private planning trial](../docs/research/connected.md), set EXPO_PUBLIC_GRAPH to the same digest as ALWAYSPCN_PUBLIC_GRAPH and EXPO_PUBLIC_API_URL to the reachable HTTPS application root before building. A browser login to code-server does not authenticate the native client. The trial uses separate cached graph storage, offers the versioned download and disables navigation. Unset EXPO_PUBLIC_GRAPH and rebuild to restore the section examples. Device and field checks remain outstanding.
