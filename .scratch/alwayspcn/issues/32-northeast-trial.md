# 32: Reconcile and trial northeast paths

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 05, 14, 16, 17, 25

[Parent spec](../spec.md) · [Delivery plan](../map.md)

## Acceptance criteria

- [x] Reconcile NParks, URA and OSM evidence across Punggol, Sengkang and the North Eastern Riverine Loop. Distinguish planned and unknown status and record crossing, grade and access limits.
- [x] Reassess the gate and build a reproducible, bounded local graph of supported paths. Test exclusions and retain Lornie.
- [x] Compare shortest and Prefer PCN visually. Document gaps before expanding.

## Comments

The owner approved the northeast milestone after ticket 31 preparations. Field and public release gates remain open.

## Answer

The separate [northeast trial](../../../docs/prototype/README.md#northeast-review--ticket-32) adds seven Tracks records to Lornie and keeps the two Serangoon branches connected only at reviewed junctions. Read the [evidence](../../../docs/research/gate.md#northeast-trial--16-december-2026) before expanding. The seven components total 4.445 km. No continuous Riverine Loop, automatic status transfer or field clearance.

At 8b40aa9 the isolated replay passed 22 pipeline tests, 44 web tests, 53 browser tests, three published trial workflows and 16 native tests. Both TypeScript checks and Expo exports passed. The authenticated code-server proxy at /proxy/3001/ displayed the two Serangoon choices and northern Punggol at 1280, 390 and 320 px. Nine local calculations sent no stops. One explicit server submission agreed with the 92 m preference result. The original port 3000 publication stayed at 4,118 bytes. Android and iOS field validation remains outstanding.
