# Release decision · 16 December 2026

**Hold public release and durable accounts.** Ticket 30 still needs real field checks. Limit trials to the [reviewed Lornie section](gate.md) with synthetic accounts. No deployment or sign-off. Require the owner to record evidence, build and dataset IDs and explicit resolution of every open gate below before authorizing rollout.

## Restore and incident rehearsal

From the root use the [publisher Python environment](../../pipelines/README.md), PostgreSQL 16 client utilities, OpenSSL and a disposable local PostGIS cluster. Use a clean shell with PGHOST set to its Unix socket directory and PGUSER to a local test role allowed to create databases and PostGIS extensions. Leave provider, account and scheduler credentials unset.

```sh
(cd web && bun install --frozen-lockfile && bun --no-env-file test auth.test.ts)
bash docs/research/recovery.sh
```

The [drill](recovery.sh) creates two random databases, seeds one with the admin fixture and synthetic account documents, takes a private custom-format dump and restores into the empty second database in one transaction. It drops only databases it created and removes the archive on exit. An empty target failed the workspace check before adding the restore step.

- PostgreSQL 16.2 on Linux, 28,440-byte archive, 0.607 seconds elapsed for pg_restore alone in one run. The workspace pins and saved routing profile matched through the document store. A second account saw no saved items. Source hashes, metadata, validation records, eligible versions and active viewport response matched.
- The restored viewport started healthy. Transactional changes to source age triggered simulated console alerts at 30 days (stale, one feature) and 90 days (expired, empty). Removing the active pointer triggered unavailable. After rollback the probe returned healthy. These counts apply only to this fixture.
- Bun 1.4.5 passed six isolated auth checks including cancelled Google authorization, admin denial, origin rejection, logout revocation and expiry. [Web beta](web-beta.md) records simulated scheduler loss, rollback and failed replacement tests.
- This tiny combined fixture excludes production role grants, provider identities, encryption keys, real graphs and cross-database consistency. It establishes no recovery time or data loss guarantee. There was no external notification, secret rotation or live identity provider.

## On-call procedure

1. Record UTC time, component, build, publication IDs and impact. Exclude cookies, tokens, search terms, stops and coordinates. Check client availability, registry freshness, graph digest and eligibility independently of scheduler status. Send ingestion failures and age warnings to the data operator. Page the service operator for unavailable or expired data, unexpected routing failures or failed backup verification. Confirm receipt, escalate unacknowledged pages to the backup operator and log resolution. Configure and test these delivery paths before launch.
2. For scheduler loss keep serving eligible publications. Inspect [Versions and recovery audit](../../web/admin/README.md) before repeating pending actions. On bad input suspend refresh, check running jobs and verify source, rights and schema. Roll back display only to a retained eligible package. Correct the worker input, resume and retry failed tasks once. Check completion, lineage and freshness. Never advance access dates on replay.
3. Suspend routing on disputed access, closure or corrupt graph. Verify cache expiry and withdrawal on clients before resuming. Rebuild and validate a compatible graph separately. Display rollback cannot undo graph changes. Never silently send stops to the server.
4. For storage failure stop writes and isolate the affected instance. Restore trusted account and publication backups into separate clean targets. Reapply reviewed role grants, reconcile deletion requests and audit history, invalidate restored sessions, then verify account isolation, plugin suspensions, publication digests, eligibility and graph lineage. Compare latest recovered writes against the incident timeline. Obtain approval for any loss before switching connections. Keep old storage isolated for investigation.
5. For suspected credential exposure restrict access, revoke affected credentials and sessions, rotate through the server secret store and restart affected processes. Separate [account secrets](../../web/accounts.md), publication readers, recovery writer and short-lived DAG token. Verify old access fails, new access remains scoped and logs and bundles contain no secrets. Recheck guest and admin paths. Record incident owner, impact and follow-up.

## Open release gates

| Area | Evidence and required resolution |
| --- | --- |
| Parity and field safety | Record eligible workflows per build on web, Android and iOS including saved data, authorization, permission withdrawal, directions and foreground/background behavior. Close ticket 30 with real devices, interruptions, closures and route checks. |
| Accessibility and performance | [Web trial](web-beta.md) covered keyboard activation, narrow touch layout and reduced motion. Desktop and narrow first calculation p95 were 133 and 184 ms over loopback. Verify screen readers, focus, text scaling, contrast, native controls, memory, network, battery and update behavior on target devices. Agree service targets under load. |
| Cost and rights | Recheck [provider limits](providers.md), redistribution, cache permissions and linked credits on every surface including offline results. Measure tile and search volume, graph egress, compute and backup storage at expected traffic. Approve quotas, budget and spend alerts. No approved operating estimate. |
| Privacy and access | Resolve [retention policy](web-beta.md#retention-decision) and supersede ADR 0003 for retained records. Verify provider consent, platform policies, location minimization, proxy redaction, account deletion, dependency review, rate limits and deployed least privilege. Rehearse credential rotation. |
| Operations | Assign responders and test notification delivery. Approve backup frequency, retention, recovery time and acceptable loss. Rehearse encrypted off-host restores at scale with separate databases, real schema migrations and reviewed grants. |

## Deployment and rollback sequence after clearance

Record the previous compatible build, configuration and publication IDs. Verify backups and rehearse migrations in staging. Apply the [publication schema and validated inputs](../../pipelines/README.md), configure restricted readers and [admin access](../../web/admin/README.md), then start one [web instance](../../web/accounts.md) for account migrations. Verify HTTPS proxy prefix, callback, WebSocket forwarding, guest map, credit links, auth boundaries, saved data and explicit routing consent. Check metrics and alert delivery before expanding traffic. Stage web first and gate native distribution separately on signed builds and device evidence.

On regression halt rollout, pause native distribution and suspend affected plugins. Return traffic to the recorded compatible build and configuration after checking schema and client compatibility. For incompatible data changes freeze writes and follow storage recovery above. Recheck installed native clients as well as web before reopening. Record rollback outcome and remaining impact.

See the [integration review and final test results](integration-review.md).

## Client verification matrix

The integration run exercised the web interface in Chromium. Android and iOS columns describe shared fixtures and build artifacts. Every device row still needs an observed result in the [native field protocol](../../native/README.md).

| Workflow | Web | Android | iOS |
| --- | --- | --- | --- |
| Guest plugin activation and suspension | Browser and API | Android manifest fixture | iOS manifest fixture |
| Mapping, PCN and Directions | Search, replacement, credits, cancellation and revocation | Action eligibility fixture, renderer pending | Action eligibility fixture, renderer pending |
| Saved data and authorization | Simulated identities, logout and denied access, isolated database restore | Token and logout fixtures, installed consent pending | Token and logout fixtures, installed consent pending |
| Local and server planning | Published Lornie graph, code-server proxy and opt-in POST | Shared consent and cache fixtures | Shared consent and cache fixtures |
| GPS, instructions and recovery | Simulated foreground fixes, offline state, voice and closures | Simulated lifecycle and shared route replays | Simulated lifecycle and shared route replays |
| Background and power | Foreground only | Notification, locked screen and energy pending | Location indicator, locked screen and energy pending |

The integrated desktop and phone [previews](../prototype/README.md#try-the-lornie-route) show a simulated fix at the start of the trial. At 1280, 390 and 320 CSS pixels the code-server checks saw a 656 m route and one POST only after deliberate server opt-in. The observed graph contained a 23 cm reversal. A regression test checks both directions for a false turn instruction. This check leaves the source and graph unchanged.

A separate replay of the synthetic recovery drill restored a 28,496-byte archive in 0.509 s for pg_restore. Stale, expired and unavailable alarms each fired in the local console, and the probe recovered. The isolated administration browser test passed. Repeating the catalogue fixtures and pgRouting checks used no production providers or live data changes.

## Singapore planning follow-up · 16 December 2026

[Planning checks and limitations](singapore.md) cover the new private publication. The repeat isolated restore took 0.974 seconds for pg_restore. Documents and the publication snapshot matched. Stale remained visible with an alert, expired was hidden with an alert, and unavailable raised an alert before recovery. This synthetic drill used no production credentials. Both Expo Hermes exports completed with the private digest. The Linux VPS has no attached Android or iOS device, installed sign-in evidence or field battery measurements. Tickets 26, 30 and 31 remain open. Release stays on hold.
