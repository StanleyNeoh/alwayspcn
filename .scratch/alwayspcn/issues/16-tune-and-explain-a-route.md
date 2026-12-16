# 16: Tune and explain a route

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 35, 36, 37, 39 · [Delivery plan](../map.md)

## What to build

Adjust a compact set of presets and signed weights and inspect the route trade-offs.

## Acceptance criteria

- [x] Provide Prefer PCN, neutral reset and only data-backed controls. Neutral returns a shortest path. Equal nonzero sliders still express preferences.
- [x] Test a longer preferred path, unknown attributes, nonnegative costs and immutable access rules. Omit unavailable weights with an explanation and restore them on return.
- [x] Show coverage, unknowns and highlighted segments. Permit session changes for guests without creating saved data.

## Comments

## Answer

Session weights, Prefer PCN and highlighting are available through Routing. Synthetic tests cover longer preferred paths and neutral behavior. Only PCN is supported on the real sample.
