# 09: Inspect published PCN paths on the map

Triage: ready-for-agent
Status: open
Type: implementation
Blocked by: 06, 08

[Parent spec](../spec.md) · Stories 5, 6, 7, 31, 32 · [Delivery plan](../map.md)

## What to build

Load published PCN geometry through a stock overlay plugin using public map and dataset capabilities.

## Acceptance criteria

- [ ] Inspect a segment, attribution, legend, freshness and source. Exercise visibility, supported layer order and opacity independently of activation.
- [ ] Use bounded spatial requests. Verify that a stopped scheduler leaves eligible data visible. Warn on staleness and restrict expired data.
- [ ] Record a reproducible source-to-map walkthrough with a real permitted sample.

## Comments
