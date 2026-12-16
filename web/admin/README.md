# Inspect publications

Configure [admin sessions](../accounts.md). Apply [publication.sql](../../pipelines/publication.sql)
to the registry before deploying. Set server-only APCN_REGISTRY_DATABASE_URL
to a read-only PostgreSQL URL, falling back to PCN_DATABASE_URL. For a local
Unix socket use e.g. `postgresql://reader@localhost:5432/alwayspcn?host=/tmp/pcn-pg/cluster`.
The equivalent Bun SQL socket parameter `path` is accepted too. Besides CONNECT
and schema USAGE, the reader needs these privileges on the publication schema.

```sql
grant select (version, metadata, published_at) on pcn_versions to reader;
grant select (version, id, name, path_type, walking, cycling) on pcn_segments to reader;
grant select on pcn_active, pcn_assessments, pcn_current_assessment,
  routing_versions, routing_active, dataset_checks to reader;
```

Set APCN_AIRFLOW_URL to the public HTTPS base of the protected Airflow UI
(local HTTP loopback is also supported). Keep all authentication in Airflow.
No credentials, signed paths, query strings or fragments. The DAG link is
optional. The console never contacts the scheduler to load evidence.

Open `./admin` and choose Datasets, then a version under Versions. Lineage links
each actual input to its retained version, which can differ from the current
publication. Sources lists the files behind active PCN paths. Preview samples
up to six permitted Tracks rows or shows internal report counts. The
[Alexandra schematic](../../docs/research/connectivity.md) illustrates a research
observation independent of the selected snapshot. It supplies no route data.

The latest successful check is a local validation or processor check, including
unchanged replays. Last change records first materialization of that version.
Neither renews upstream access. Historical reports and graph versions can
lack publication dates, old snapshots can lack byte counts and checks begin
with the first successful run after the schema update.

## Isolated browser check

Use the [publisher dependencies](../../pipelines/README.md), Bun, uv and
Playwright Chromium. From the repository root, with libpq pointing at a
test cluster and PGUSER set, use a new disposable database.

```sh
export PGDATABASE=apcn_test_admin
createdb "$PGDATABASE"
python -m web.admin.fixture
cd web
bun install --frozen-lockfile
bun test auth.test.ts
uv run admin/browser.py
```

The test server signs an in-memory admin into a loopback fixture. Only run
it against synthetic data. No Google account or scheduler is required.

## Recover a failed Tracks publication

Reapply publication.sql and deploy the matching DAG before enabling controls.
Keep the registry reader unchanged. Set APCN_RECOVERY_DATABASE_URL on the
server only to a separate role on the same registry and schema. Without this
setting the console remains read-only. In addition to CONNECT and USAGE the
role needs the following grants.

```sql
grant select on recoverable_paths to recovery;
grant select(version), update(version) on pcn_active to recovery;
grant select, insert, update(outcome) on recovery_audit to recovery;
```

Set APCN_AIRFLOW_URL to the trusted Airflow 3.1.8 deployment serving both
UI and API. Supply a short-lived server-only APCN_AIRFLOW_TOKEN with DAG and
run read, trigger, clear and pause access limited to pcn_paths. Rotate on
expiry. Operators need their own Airflow access for run and task log links.
The console sends authenticated requests only to the configured DAG, rejects
redirects and loads status independently of registry reads.

* In pcn_paths Overview check the latest manual run and its logs. Correct the
  failed input first. Retry clears failed tasks for that run. Refresh starts
  a new run using the reviewed files on the worker. Suspend pauses the DAG.
  Running tasks may finish. Resume before triggering further work.
* In Versions, backfill recomputes retained counts from the selected Tracks
  version without switching any pointer. This manual DAG has no time schedule.
* Roll back switches the complete display package in one transaction with its
  audit entry. The prior validation record, retained source digests, schema,
  permissions, required plan inputs and expiry must still pass. A stale
  publication keeps its original warning. Use the graph pipeline for a new
  reviewed graph. Independent assessments retain their documented lineage.
* Check recovery_audit for actor, time, action, target version where applicable
  and outcome. Accepted means the scheduler acknowledged the request. Check
  Airflow for completion before repeating a pending or unconfirmed action.
  Registry reads and rollback remain available during scheduler downtime.

The isolated browser check uses a loopback Airflow simulator and disposable
PostGIS data. It exercises all five scheduler actions, rejected versions,
loss of scheduler access and restoration of the prior publication.
