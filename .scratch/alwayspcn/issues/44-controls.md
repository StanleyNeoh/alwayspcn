# 44 · Make the two-point planner easy to operate

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 38

## Acceptance criteria

- [x] Keep primary controls visible and prevent controls covering markers on desktop and mobile. Preserve accessible editing, explicit consent and full attribution.

## Comments

Desktop review of the new national planner found Calculate below the visible panel and the second marker under the compass. Retain earlier trials.

## Answer

Both planner browser scenarios and 53 mapping browser tests passed. The six real proxy calculations used the local solver and kept the markers visible. See [evaluation and limits](../../../docs/research/singapore.md).
