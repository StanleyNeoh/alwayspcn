# 28: Present turn instructions and voice guidance

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 27

[Parent spec](../spec.md) · Stories 46 · [Delivery plan](../map.md)

## What to build

Show upcoming maneuvers and deliver optional voice prompts as the traveler advances.

## Acceptance criteria

- [x] Check ordered instructions against known turns. Prevent duplicate prompts under jitter.
- [x] Keep mute, exit, recenter and status accessible. Handle unavailable speech gracefully.
- [x] Verify cleanup on exit and respect reduced motion and screen reader controls.

## Comments

## Answer

Guidance follows ordered turns with optional speech, recenter and cancellation. Browser tests replayed jitter, muted and unavailable speech, reduced motion, narrow controls and cleanup. The 50 m threshold needs field validation.
