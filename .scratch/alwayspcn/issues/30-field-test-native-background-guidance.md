# 30: Field-test native background guidance

Triage: ready-for-agent
Status: open
Type: implementation
Blocked by: 26, 28, 29

[Parent spec](../spec.md) · Stories 44, 45, 46, 47, 48 · [Delivery plan](../map.md)

## What to build

Continue navigation with approved background permissions and recover safely after suspension.

## Acceptance criteria

- [ ] Exercise both Android and iOS on real devices. Document permission changes, background transitions, battery impact and GPS loss.
- [ ] Verify voice, rerouting, opt-out, exit and foreground recovery. Stop location work when the journey ends.
- [ ] Record field evidence and outstanding platform limitations. Exclude precise histories from default storage.

## Comments

Prepared the native guidance adapters and field protocol in native/README.md. Fifteen native tests passed and both Hermes bundles exported. Blocked by ticket 26 for field evidence. Actual permission changes, locked delivery, battery measurements and teardown on both operating systems remain unverified.

16 December 2026 · Field work remains blocked by 26. The new Singapore publication is for planning only. Use the approved guidance trial for the device protocol. See [release evidence](../../../docs/research/release.md).
