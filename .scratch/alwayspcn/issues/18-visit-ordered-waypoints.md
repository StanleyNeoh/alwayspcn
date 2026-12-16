# 18: Visit ordered waypoints

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 40 · [Delivery plan](../map.md)

## What to build

Add, remove and reorder intermediate stops on the map and replan in the chosen order.

## Acceptance criteria

- [x] Demonstrate a change in stop order and verify the route visits each stop in order under the selected mode.
- [x] Identify a failed leg without drawing an unverified shortcut. Preserve the remaining inputs for correction.
- [x] Exercise the same workflow with keyboard and mobile controls.

## Comments

## Answer

Ordered stops support backtracking and leg-specific errors without losing inputs. Four targeted browser workflows passed with keyboard and mobile checks.
