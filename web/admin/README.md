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
