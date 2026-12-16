# 07: Find and inspect a place

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 06

[Parent spec](../spec.md) · Stories 3, 4, 7, 8 · [Delivery plan](../map.md)

## What to build

Search from the map, select a result and inspect it in an accessible panel or sheet.

## Acceptance criteria

- [x] Group and filter providers. Simulate a slow and a failing provider while another returns selectable results.
- [x] Handle empty and denied states. Restore focus and unrelated viewport state on close. Reopen supported map and feature links.
- [x] Exercise keyboard, touch, back behavior, reduced motion and a single active mobile sheet.

## Comments

16 December 2026 UTC — A manual Photon search through authenticated code-server returned five hits for Gardens by the Bay. Three read “Gardens by the Bay · 018593”. Results now show feature type and address or locality when available, add coordinates for remaining ties and collapse repeated labels at the same point. A synthetic 320 px Chromium fixture covers selection and horizontal fit without further live requests.

## Answer

Mapping searches a hand-authored AlwaysPCN prototype list of 16 approximate Singapore landmarks, including Kallang Riverside Park. These pins illustrate areas, not verified entrances. Typing only filters the local list. Select **Search Photon** for occasional manual public landmark queries under the [research gate](../../../docs/research/gate.md). Common coordinates and postcodes trigger a warning. This heuristic cannot identify every private query. No reverse lookup or persistent Photon result store.

Select a place to see its source, coordinates and pin. Close, Escape or browser Back dismisses the shared panel and restores focus and the earlier camera. Open **Map link** for the Singapore viewport at search opening, or **Place link** for local details. Example fragments are `#map=1.336,103.833,13` and `#place=Marina%20Barrage`. Photon results have no share links.

From `web/`, `bunx tsc` and `uv run mapping/browser.py` passed. All 15 Chromium tests used fixtures, including proxy links, permission denial, reduced motion, keyboard and touch, interrupted search and provider isolation. The live Photon follow-up is recorded above. Physical devices remain untested.
