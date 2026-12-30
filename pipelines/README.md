# Data pipelines

## Singapore release

From the repository root with uv installed, run `uv run --python 3.12 pipelines/sync.py`. This refreshes the seven public inputs under `.temp/network/`. The server can use the [public starter](../data/README.md) until the first successful refresh. See [network operations](../docs/network-operations.md) for scheduling, local guide import, validity and rollback, and [graph construction](national.md) for the routing rules.

Run the network and graph tests without a database or live provider access.

```sh
uv run --python 3.12 --with pytest --with 'psycopg[binary]' \
  --with osmium==4.4.0 --with scipy==1.16.3 --with shapely==2.2.0 \
  --with requests==2.34.2 --with defusedxml==0.7.1 \
  python -m pytest -q pipelines/test_network.py pipelines/test_national.py
```

## Optional PostGIS and Airflow lab

This independent publisher exercises reviewed snapshots, permissions, lineage and recovery. It has its own SQL reader and [admin console](../web/admin/README.md). It does not serve the Singapore map or build routing graphs. For container setup see the [Compose guide](../ops/test/README.md).

If the reviewed files are unavailable, you can still [run the tests](#prepare-the-test-environment) and [exercise Airflow with synthetic data](#check-airflow-without-reviewed-downloads).

Use the [reviewed sample](../docs/research/catalogue.md) from [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view), accessed 16 December 2026 under the [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence). Keep the original GeoJSON bytes. A new download can differ. Review rights, schema and coverage before changing the hash and access date in [the operational definition](tracks.json). The manual publisher checks the file digest before import. It does not poll providers or verify rights.

### Retrieve the reviewed input

Use a retained copy of each reviewed file where available. These commands use curl and jq to check what the provider offers today. Stop on any checksum mismatch. The [December audit](../docs/upgrade-audit.md) found changes in three of the four downloads. The temporary download URL is short-lived. The public endpoint can rate-limit requests. On 16 December 2026, an anonymous download returned 25,252,264 bytes matching the reviewed hash. A mismatch means the source has changed. Review a replacement separately before publishing it.

```sh
export TRACKS_FILE="$(mktemp -d)/tracks.geojson"
url=$(curl -fsS https://api-open.data.gov.sg/v1/public/api/datasets/d_306cc1018cb733346681883ee6d73054/poll-download | jq -er '.data.url')
curl -fsSL "$url" -o "$TRACKS_FILE"
printf '%s  %s\n' "$(jq -r .sha256 pipelines/tracks.json)" "$TRACKS_FILE" | sha256sum -c -
```

For the Loop supplement, check the reviewed [NParks Park Connector Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view) from the same access date under the same licence. The Loop supplement is optional for the CLI. The Compose replay uses all four files.

```sh
export LOOP_FILE="$(dirname "$TRACKS_FILE")/loop.geojson"
url=$(curl -fsS https://api-open.data.gov.sg/v1/public/api/datasets/d_a69ef89737379f231d2ae93fd1c5707f/poll-download | jq -er '.data.url')
curl -fsSL "$url" -o "$LOOP_FILE"
printf '%s  %s\n' "$(jq -r .sha256 pipelines/loop.json)" "$LOOP_FILE" | sha256sum -c -
```

For the Master Plan comparison, also retrieve both reviewed URA files. Omit both to replay just NParks. Their definitions share the same licence, access date and freshness policy.

```sh
export URA_CONNECTORS_FILE="$(dirname "$TRACKS_FILE")/ura-connectors.geojson"
export URA_CYCLING_FILE="$(dirname "$TRACKS_FILE")/ura-cycling.geojson"
for key in connectors cycling; do
  file="$(dirname "$TRACKS_FILE")/ura-$key.geojson"
  id=$(jq -r ".$key.sourceUrl" pipelines/ura.json | cut -d/ -f5)
  url=$(curl -fsS "https://api-open.data.gov.sg/v1/public/api/datasets/$id/poll-download" | jq -er '.data.url')
  curl -fsSL "$url" -o "$file"
  printf '%s  %s\n' "$(jq -r ".$key.sha256" pipelines/ura.json)" "$file" | sha256sum -c -
done
```

### Prepare the test environment

Set libpq environment variables (`PGHOST`, `PGPORT`, `PGUSER` and `PGDATABASE`) for a fresh test database with PostGIS enabled in `public`. Tests create isolated schemas. The role needs permission to create schemas and install the publication tables. Run from the root. The tests use synthetic inputs and can run before you have any reviewed files.

```sh
uv venv --python 3.12 .temp/publication
source .temp/publication/bin/activate
uv pip install 'psycopg[binary]==3.3.10' pytest osmium==4.4.0 scipy==1.16.3 \
  shapely==2.2.0 requests==2.34.2 defusedxml==0.7.1
python -m pytest -q pipelines
```

### Set up the manual DAG

With the virtual environment active, configure isolated Airflow metadata. The task worker uses the same libpq variables as the publisher. This DAG has no automatic schedule.

```sh
uv pip install apache-airflow==3.1.8
export PYTHONPATH="$PWD" AIRFLOW_HOME="$(mktemp -d)"
export AIRFLOW__CORE__LOAD_EXAMPLES=False AIRFLOW__CORE__DAGS_FOLDER="$PWD/pipelines/dags"
airflow db migrate
airflow tasks list pcn_paths
```

### Check Airflow without reviewed downloads

With the above environment, run a backfill against a new disposable database. This check needs permission to create the database and enable PostGIS. The [admin fixture](../web/admin/fixture.py) creates synthetic versions. The first task recomputes the reports for the selected version. The other three tasks skip processing during a backfill. The active publication stays unchanged.

```sh
(
  set -eu
  export PGDATABASE=apcn_test_dag
  createdb "$PGDATABASE"
  python -m web.admin.fixture
  version=$(psql -XAt -v ON_ERROR_STOP=1 -c 'select version from pcn_active join recoverable_paths using(version)')
  test -n "$version"
  airflow dags test pcn_paths -c "{\"backfill\":\"$version\"}"
  test "$version" = "$(psql -XAt -v ON_ERROR_STOP=1 -c 'select version from pcn_active')"
)
```

The subshell keeps your original database settings. The disposable database remains available for inspection. Use a new `apcn_test_` name on the next run.

### Publish reviewed files

For the full import, install the schema once in a fresh database and set `TRACKS_FILE` to the absolute reviewed path. The CLI runs independently of Airflow.

```sh
psql -v ON_ERROR_STOP=1 -f pipelines/publication.sql
python -m pipelines.publication "$TRACKS_FILE" "${LOOP_FILE:-}" "${URA_CONNECTORS_FILE:-}" "${URA_CYCLING_FILE:-}"
```

To run the same publication through Airflow, export the reviewed paths in the worker environment and use the [manual DAG setup](#set-up-the-manual-dag).

```sh
airflow dags test pcn_paths
```

After the command exits, query PostgreSQL directly. No Airflow process or Python runtime is required for reads.

```sh
psql -c "select p->'metadata', jsonb_array_length(p->'features') from pcn_paths(103,1,105,2) p"
```

## Reader contract

Use `pcn_paths(west,south,east,north[,tolerance])` with validated WGS84 viewport bounds and optional nonnegative simplification tolerance in degrees (default zero). Returns SQL NULL before first publication, then a GeoJSON FeatureCollection with registry metadata. A feature has a clipped line or multiline, numeric ID scoped to the version, name, pathType, walking and cycling (Y, N or null for unknown). Show attribution, source link, access date and licence link with the layer. No routing inference.

Tracks keep their source OBJECTID. Loop records have `properties.source = "loop"`, the loop name in pathType and null permissions. Their API ID is 2³¹ + OBJECTID. PostGIS stores them under negative keys so they draw first. Both definitions determine the version. The Loop bytes are retained in pcn_loop_sources. Display both attribution links with the shared date and licence. [Coverage and limitations](../docs/research/gate.md#punggol-coverage-review).

URA connector and cycling IDs add 2³² and 2³³ respectively to OBJECTID. The publisher retains raw files in pcn_plan_sources and leaves permissions null. Identical whole geometries within a URA class share the lowest display ID and list original OBJECTIDs in sourceIds. Source and pathType reflect CLASSIFCTN or PRP_STATUS, except that identical cycling lines with both statuses become CONFLICT. See the [overlap replay](../docs/research/pcn-status-sources.md#overlap-experiment-and-display-decision). The [Master Plan comparison](../docs/research/gate.md#master-plan-comparison) documents interpretation. Display every source link.

For the SQL reader, warn at 30 days from source access and withhold features at 90 days. These are local policy choices. Replaying the same file does not renew it. Version identity hashes the sorted definition including the reviewed source digest. Advance the processor identifier and supported version check when changing transformation or validation semantics. The original bytes, metadata and spatial rows are committed with the active pointer. Historical snapshots are retained locally.

### Historical reference from 16 December 2026

Local execution and Airflow 3.1.8 DAG test run `manual__2026-12-16T05:02:46.303953+00:00` returned version `1c672d4c1fa0432c4d9b70c88fffc7687796bd38ec5eb182a6640a3065fb3778`. Of 15,425 source features, 2,765 were connectors, 357 prohibited cycling and 19 had unknown cycling status. After a checksum rejection with Airflow stopped, both full and simplified reads still returned 2,765 connectors. The synthetic replay test also supplies matching fixture hashes to exercise parser rejection and transaction rollback on malformed geometry.

## Reviewed sections

The CLI and Airflow read [sections.json](sections.json) for each supplied Loop or Master Plan snapshot. This separate file pins original dataset hashes and OBJECTIDs. Its applicable entries participate in the publication hash. A mismatch, missing representative ID, duplicate assignment or invalid status rejects the transaction. Reassess entries against new source versions and check for newer announcements before changing the digest. See the [review record](../docs/research/pcn-status-sources.md#section-review). The original files, classifications, geometry and permissions are unchanged.

## Incremental PCN assessments

The publisher command above refreshes three internal reports. Existing PCN snapshots can seed the reports
without another download or any change to map versions. With the same database
environment, run this from the repository root.

```sh
python - <<'PY'
import psycopg
from pipelines.refresh import DEFINITIONS, current, levels, refresh

print(levels(DEFINITIONS))
with psycopg.connect(autocommit=True) as db:
    print(refresh(db))
    print(current(db, "pcn_summary"))
PY
```

[Definitions](refresh.py) drive preflight and Airflow task dependencies.
The two level-2 tasks can run independently after `publish_tracks`.

| Dataset | Inputs | Meaning |
| --- | --- | --- |
| pcn_permissions | pcn_paths | Counts of allowed, prohibited and unknown cycling permissions on Tracks connectors |
| pcn_reviews | pcn_paths | Counts of existing and planned reviewed section IDs across supplied supplements |
| pcn_summary | pcn_permissions, pcn_reviews | Tracks connector count, number with known cycling permission and separate count of reviewed section IDs |

Reviewed IDs and Tracks connectors have different populations. These counts
cannot establish coverage, connectivity or permission on reviewed alignments.
Each report records the versions it actually consumed in `inputs`. Follow those
versions through `pcn_assessments` and `pcn_versions` for the underlying evidence.
The section digest identifies the applicable reviews stored in the original
snapshot. A new supplement hash still requires review.

Each processor consumes only the attributes listed above. Changing unrelated
timestamps or source bytes preserves the existing report and its original
lineage. Change the processor version, configuration, schema or validation
identifier in the definition when its meaning changes. Unchanged report values
stop propagation. By default the summary uses the latest compatible published
counts. Set `sameAccess=True` on its definition to require matching source access
dates and wait for both branches to catch up. The report records the earliest
input access date. Map expiry rules remain independent.

For batches, call `publish` for the inputs and `refresh(db)` after the batch.
The active pointers retain the latest request even across worker failure.
Use read-committed autocommit connections for independent report commits.
Workers serialize per output and check the input versions again after work.
Retry with the same call. Use `refresh(db, force={"pcn_permissions"})` to
rerun that calculation, or `publish(..., urgent=True)` to run all affected
calculations in the publishing transaction before it returns. A failed urgent
calculation rolls back that source change too. The manual Airflow DAG runs
one task per definition and the CLI drains changes immediately after source
commit. Neither polls for new versions in the background.
