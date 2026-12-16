# 28: Present turn instructions and voice guidance

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 27

[Parent spec](../spec.md) · Stories 46 · [Delivery plan](../map.md)

## What to build

Show upcoming maneuvers and deliver optional voice prompts as the traveler advances.

## Acceptance criteria

- [ ] Check ordered instructions against known turns. Prevent duplicate prompts under jitter.
- [ ] Keep mute, exit, recenter and status accessible. Handle unavailable speech gracefully.
- [ ] Verify cleanup on exit and respect reduced motion and screen reader controls.

## Comments
