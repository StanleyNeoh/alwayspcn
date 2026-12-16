# 04: Benchmark routing and graph delivery

Triage: ready-for-agent
Status: resolved
Type: research
Blocked by: 03

[Parent spec](../spec.md) · Stories 35, 36, 37, 38, 41, 42 · [Delivery plan](../map.md)

## What to build

Produce repeatable route and memory comparisons that inform engine and loading choices.

## Acceptance criteria

- [x] Compare the four candidates in the spec or document blockers. Check directed access, closures, per-request weights, neutral shortest paths and score parity.
- [x] Benchmark bounded linear and exponential costs on synthetic optima and Singapore cases. Include a route that leaves and re-enters a partition.
- [x] Compare compressed complete and partitioned graphs. Measure transfer size, peak memory by stage, latency and interrupted restarts on constrained hardware. Record untested environments.

## Comments

## Answer

[Routing benchmark and replay](../../../docs/research/routing.md) found score parity across 17 Singapore cases. Prototype lazy source partitions with bounded linear costs. Clipping to the endpoints’ partition missed a shorter route. Recheck device limits, permissions and access before navigation. GraphHopper and Valhalla remain unmeasured.
