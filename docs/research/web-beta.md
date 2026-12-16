# Responsive web verification · 16 December 2026

**No-go for public beta or retaining real user data.** Continue isolated trials on the [reviewed Lornie section](gate.md#revised-decision-for-14--16-december-2026). The owner approved Light after 06, reported gaps and deferred additional PCN coverage after 09. No owner sign-off on this beta. A useful next review would check if a guest can distinguish indicative lines from eligibility, change a preference and recover a trip unaided.

## Replay

Use Bun 1.4.5 and Playwright Chromium 1.66.0 on Linux. Keep account credentials unset. Use the pinned [Tracks file and publication setup](../../pipelines/README.md). Point libpq at disposable PostGIS with TRACKS_FILE set and run `python -m pytest -q -p no:cacheprovider pipelines` from the root. Use a separate disposable database for the [admin browser check](../../web/admin/README.md#isolated-browser-check). Use only a read-only PCN_DATABASE_URL for the published viewport and graph. From web, with the local test publication active, run

```sh
bun install --frozen-lockfile
bunx tsc
TEST_ROUTING_GRAPH=1 bun test
uv run mapping/browser.py
PYTHONDONTWRITEBYTECODE=1 SAMPLES=20 uv run mapping/trial.py > /tmp/trips
sort -k1,1 -k2,2 -k3,3n /tmp/trips | awk 'NR % 20 == 19'
```

- All 21 pipeline tests passed. Reviewed Tracks replay produced a graph with matching parent lineage. Malformed replacements preserved the prior publication. This was a separate transactional replay from the read-only web trial.
- TypeScript passed. 26 Bun checks passed including Kallang, the 18 directed Lornie edges, device/server agreement, session expiry, revocation, plugin suspension, admin access and recovery origin. The skipped concurrent workspace test passed separately with APCN_TEST_DATABASE set to a disposable database for `bun test workspace.test.ts`.
- The admin browser fixture passed against disposable publications. It exercised the simulated scheduler, rejected invalid recovery attempts and restored a prior version during scheduler failure. No live Airflow changes.
- Browser checks used loopback Bun servers and local provider responses. Covered tile loss, search, credit links, proxy paths, guest and account state, denied location, preference changes, interrupted calculation and explicit recovery. Reload during digest verification produced zero automatic retries or server submissions. Server calculation required selection. A waypoint tap landed on the sheet at 390 × 844 and a range input caused horizontal overflow at desktop width. Fitting above the measured sheet and sizing the slider within its container fixed both.

## Published trial

The trial used the local PCN reader and graph b6682e28d5c63f14d0b6028bcfddd8a49b6ec3706c03fc6da375855f98485e75. Both layouts used reduced motion and denied location. Guests chose Cycling, Use Lornie example and Prefer PCN. Linked map credit remained accessible. No graph requests before Calculate. Each explicit calculation made one empty GET without stops. After the first result the trial aborted the next graph request, verified cached recovery and selected Highlight PCN. Both results showed 656 m, score 328.0, NParks Tracks and the licence. This single path cannot demonstrate a change of geometry.

Nearest-rank p95 in milliseconds across 20 fresh browser contexts per layout. Attempt 1 includes network access over loopback. Attempt 2 includes failed retrieval and local cache verification. Timings include Playwright activation and polling for result text, with concurrent test activity. These measure the local user flow only.

| Layout and activation | First | Cached recovery |
|---|---:|---:|
| 1280 × 720 keyboard activation | 133 | 218 |
| 320 × 568 emulated touch | 184 | 257 |

The Lornie envelope measured 4,118 JSON characters. The [research targets](gate.md#evidence-and-acceptance-targets) compare identical short trips on a much larger network. The [earlier Linux trial](routing.md) used 1,940,051 / 4,288,866 compressed bytes (45.2%) and the independent replay used 99,228 / 234,076 KiB peak RSS (42.4%). These meet the provisional 50% payload and 60% memory limits for that short fixture only. The full sequence reached 67.5% of baseline memory. No browser memory or physical low-memory device result establishes release fitness. Still needed are device measurements through graph updates, network and battery trials, field and closure checks, sustained provider terms and costs, real Google consent and review of proxy logging. External tile requests can disclose the viewed area even when route calculation is local.

## Retention decision

[ADR 0003](../adr/0003-greenfield-breaking-changes.md) still fits disposable test data. Keep real accounts, saved places, trips and audit history out of this environment. Before enabling durable use, supersede the data-loss allowance for retained records. Define retention and deletion by record type, test migrations and restore from backup, verify access isolation, and check that proxies and telemetry exclude location payloads. The simulated session and request checks cannot establish those guarantees in deployment.
