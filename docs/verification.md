# Verify AlwaysPCN

Use the [web setup](../README.md#run-locally) and [native setup](../native/README.md) to install the client dependencies. The [CI workflow](../.github/workflows/web.yml) checks both clients and the Singapore data pipeline.

## Automated checks

From the repository root, run the following with Bun and uv. The Python tests use local fixtures and the packaged data. The browser suites use Chromium with controlled map and routing responses.

```sh
uv run --python 3.12 --with-requirements pipelines/sync.py --with pytest python -m pytest -q pipelines
uvx --from playwright==1.66.0 playwright install chromium --only-shell
(cd web && bunx tsc && bun test && uv run mapping/browser.py && uv run routing/browser.py)
(cd native && bunx tsc && bun test)
```

For the [workspace database check](../web/accounts.md#checks), use a disposable PostgreSQL database. Web tests otherwise skip that case. The sign-in tests use test credentials. Exercise a real Google callback on the target origin before enabling accounts for users.

## Route checks

Use a valid Singapore release. From the root, compare walking and cycling results for three trips with the defaults and each road penalty changed individually. The script compares the local solver with the server handler in process, including the route geometry.

```sh
bun web/routing/checks/penalties.ts
```

With the [local server](../README.md#run-locally) running, check a trip from Gardens by the Bay to East Coast Park in Chromium.

```sh
uv run web/routing/checks/browser.py http://127.0.0.1:3000/
```

The device calculation, cached calculation during a simulated network failure and explicit server calculation must agree. Only the last calculation sends the trip to the server. The check then follows the returned route with simulated positions while offline and verifies that no new requests occur through arrival. Use the [independent graph check](../pipelines/national.md#check-a-published-graph) to compare route scores with SciPy and exercise map pins across Singapore.

### Live navigation

Run `(cd web && uv run routing/browser.py -v -k test_live)` for the navigation cases. These use simulated browser positions, orientation events and a small Singapore graph. They cover phone and laptop layouts, the selected route, automatic and manual rerouting, remaining stops, permission denial, stale or imprecise fixes, suspension, optional voice, wake locks and cleanup. The tests record requests to detect accidental transmission of live coordinates, including after a server calculation.

Before release, try a familiar short route on a phone and a laptop over HTTPS. Verify that the blue position marker is visible outside the panel, **Overview** and **Recenter** work, and the previous path turns grey. Test an off-route diversion, a stop and the final approach. Check that switching tabs pauses location and that **End navigation** releases it. Compare spoken and visible directions with posted signs. Check approximate location mode separately. Some laptops may be unable to supply a precise fix.

On a phone with a compass, allow motion and orientation when prompted. While stationary, turn through north in both directions and switch between portrait and landscape. Check **Facing** against a known landmark. The marker should point up as the map turns underneath it. Drag, pinch and rotate the map, then turn the phone again. Only the marker should turn. Collapse the panel and tap the crosshair to restore position, heading, zoom and pitch. Repeat with motion access denied and check that GPS guidance continues.

## Release checks

- Verify the [deployment](coolify.md), sign-in callback, plugin controls and workspace sync. Confirm the first scheduled refresh runs and inspect [per-source status](network-operations.md#monitoring-and-recovery).
- Compare the published files with [source dates and credits](../data/README.md). Check permission before importing a community map. Keep private files out of the public bundle.
- Test location permission, route editing, server consent, large text and screen readers. Follow the [device checklist](../native/README.md#singapore-verification) on Android and iOS. Bundle export alone cannot establish device behavior.
- Review on-the-ground access separately. Graph checks cannot confirm live closures or conditions at a crossing.
