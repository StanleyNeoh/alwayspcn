# 16: Tune and explain a route

Triage: ready-for-agent
Status: claimed
Type: implementation
Blocked by: 15

[Parent spec](../spec.md) · Stories 35, 36, 37, 39 · [Delivery plan](../map.md)

## What to build

Adjust a compact set of presets and signed weights and inspect the route trade-offs.

## Acceptance criteria

- [ ] Provide Prefer PCN, neutral reset and only data-backed controls. Neutral returns a shortest path. Equal nonzero sliders still express preferences.
- [ ] Test a longer preferred path, unknown attributes, nonnegative costs and immutable access rules. Omit unavailable weights with an explanation and restore them on return.
- [ ] Show coverage, unknowns and highlighted segments. Permit session changes for guests without creating saved data.

## Comments
