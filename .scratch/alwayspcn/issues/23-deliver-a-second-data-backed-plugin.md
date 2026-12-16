# 23: Deliver a second data-backed plugin

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 08, 20

[Parent spec](../spec.md) · Stories 6, 9, 18, 20, 31 · [Delivery plan](../map.md)

## What to build

Use the approved shortlist to demonstrate a materially different capability such as a weather-only Layer.

## Acceptance criteria

- [x] Publish a permitted source or use an approved live integration. Explain freshness and unavailable data. Avoid empty tabs.
- [x] Activate using ordinary registration. Hide the layer without disabling the plugin. Disable it and verify contribution cleanup.
- [x] Simulate missing optional data and a rendering or asynchronous failure. Unrelated map state remains usable.

## Comments

## Answer

[Rainfall](../../../web/weather/README.md) is an account-only optional point layer with five-minute request spacing per process. Chromium tested access, missing readings, errors and lifecycle on recorded data.
