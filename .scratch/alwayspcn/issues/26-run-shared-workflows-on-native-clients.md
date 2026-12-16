# 26: Run shared workflows on native clients

Triage: ready-for-agent
Status: open
Type: implementation
Blocked by: 06, 15, 20

[Parent spec](../spec.md) · Stories 7, 8, 13, 48 · [Delivery plan](../map.md)

## What to build

Launch development builds on Android and iOS using shared plugin contracts and the same application API.

## Acceptance criteria

- [ ] Exercise stock map, location permission, guest planning, activation, back gestures and bounded navigation with overflow.
- [ ] Verify native renderer compatibility, secure sign-in flows, logout and platform requirements. Document unmet device checks.
- [ ] Run parity fixtures against the configured public capabilities. Keep the admin console web-only.

## Comments

Native development projects, parity fixtures and both Hermes bundles are available. See native/README.md. Remains open for actual Android and iOS launch, renderer, gestures, installed sign-in and device checks. No hardware or signing setup available here.

16 December 2026 · Both Singapore Hermes bundles exported and 20 native tests passed. Installed app, gestures, rendering and sign-in need Android and iOS devices. See [release evidence](../../../docs/research/release.md).
