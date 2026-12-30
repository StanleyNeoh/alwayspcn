# Integration review · 16 December 2026

> Historical study. Use the [project documentation](../README.md) for current features, setup and verification.

Review of changes since bd962b8 against the local spec and repository rules. These findings describe the implementation at 57bf379 before corrective changes.

## Standards

- **ADR 0009**. Native guidance imported Expo location and speech directly. The native shell only checked dataset access before activating the contribution. Withdrawing location permission from the manifest could leave GPS available.
- **ADR 0008**. The web shell used the implementation’s permission declaration independently of the registered manifest. A replacement could obtain location access without a corresponding registered permission.
- **Duplicated code, judgment call**. The web and native planners separately checked saved stops and score tolerance. Only native rejected more than 34 points.
- **Shotgun surgery, judgment call**. Both planners repeated the coordinates for Directions eligibility. Expanding the trial would require edits in both clients.

## Spec

- **Stories 45 and 46**. On a 100 m return trip with 8 m accuracy, a 94 m fix followed by 100 m failed to confirm the turnaround. Reverse travel from 90 m to 60 m then appeared uncertain.
- **Story 46**. After 96 m, repeated endpoint fixes at 100 m with 5 m accuracy failed to confirm arrival. Guidance still reported 4 m to go.
- **Story 44**. A closure behind the traveler interrupted the journey. The remaining route needs to include any later traversal of the same segment.

Four standards findings, led by native device access outside the permission boundary. Three spec findings, led by missed turnarounds.

## Verification after fixes

Commit e250073 addresses the seven findings. The registered manifest now controls access to location and speech through the shell. Both planners share one saved-trip decoder and Directions eligibility function. The progress replays confirm a return leg, arrival inside the movement tolerance, and closure handling for passed and repeated segments.

At integration commit 1c3bedf, web and native type checks passed. All 42 web tests including database fixtures, 52 browser tests and 16 native tests passed. A separate browser run confirmed the desktop and two mobile layouts, with no route submission before opt-in. With Node 24.22.1 on PATH, bunx expo export completed for Android (2.12 MB Hermes bundle) and iOS (2.11 MB). These automated checks do not satisfy the [field and release gates](release.md).
