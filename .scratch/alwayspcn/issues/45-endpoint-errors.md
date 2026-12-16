# 45 · Identify unreachable pins

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 38

## Acceptance criteria

- [x] When a Singapore pin is too far away, name the failed stop on local and opt-in server requests so the user can move it. Never invent a connection.

## Comments

A mobile selection had no nearby cycling segment. The previous failure message did not identify which pin to change.

## Answer

Local errors and validated server responses name the failed stop. The Changi and Sentosa samples identify End. The planner clears cancellation controls after failure. See [evaluation and limits](../../../docs/research/singapore.md).
