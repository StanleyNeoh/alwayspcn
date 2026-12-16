# 04: Benchmark routing and graph delivery

Triage: ready-for-agent
Status: claimed
Type: research
Blocked by: 03

[Parent spec](../spec.md) · Stories 35, 36, 37, 38, 41, 42 · [Delivery plan](../map.md)

## What to build

Produce repeatable route and memory comparisons that inform engine and loading choices.

## Acceptance criteria

- [ ] Compare the four candidates in the spec or document blockers. Check directed access, closures, per-request weights, neutral shortest paths and score parity.
- [ ] Benchmark bounded linear and exponential costs on synthetic optima and Singapore cases. Include a route that leaves and re-enters a partition.
- [ ] Compare compressed complete and partitioned graphs. Measure transfer size, peak memory by stage, latency and interrupted restarts on constrained hardware. Record untested environments.

## Comments
