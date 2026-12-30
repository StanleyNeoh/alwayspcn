# 06: Prototype the guest map as a plugin

Triage: ready-for-agent
Status: resolved
Type: implementation
Blocked by: 05

[Parent spec](../spec.md) · Stories 1, 2, 8, 18 · [Delivery plan](../map.md)

## What to build

Launch a runnable responsive map through a registered Mapping Plugin so the owner can evaluate the first visible experience.

## Acceptance criteria

- [x] Start with a failing browser test for the configured default workspace. Open on Singapore without login or routing initialization. Show attributed tiles, zoom, orientation and permission-aware locate.
- [x] Demonstrate replacement with a test workspace using ordinary registration. Keep renderer dependencies out of the shell. Run the slice with fixtures and CI without Airflow.
- [x] Provide launch instructions, desktop and phone-sized previews and a short walkthrough. Record feedback or pending review before treating later UI choices as settled.

## Comments

Owner could not see the selector. Added a visible Map style label and versioned app assets. Verified on an authenticated code-server proxy at 320, 390 and 1280 px. The original issue was not reproducible in a fresh browser.

The owner reported JavaScript failing through the code-server proxy. Root-relative URLs bypassed the proxy prefix. The browser regression now covers the script, stylesheet and map worker. Verified HTTP 200 for all three and a visible zoom control through an isolated authenticated code-server instance on the old port 3000 preview.

Owner confirmed the proxy works and requested a less cluttered default with a choice of styles. Mapping now offers Light, Dark and Classic OSM. Updated [previews](../../../docs/prototype/README.md) await review before later tickets.

30 December 2026 UTC — The VS Code Server deployment has been retired. Use the [origin-root setup](../../../README.md#run-locally) and [current checks](../../../docs/upgrade-verification.md).

## Answer

[Launch instructions, walkthrough and live previews](../../../docs/prototype/README.md) cover the guest map on desktop and phone. The initial browser test failed on missing linked credit in an empty workspace. The registered Mapping Plugin now renders Singapore without Routing. Nine synthetic browser scenarios and TypeScript checks pass locally. CI runs the fixture checks independently of Airflow. Public tile availability remains variable.
