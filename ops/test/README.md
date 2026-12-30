# AlwaysPCN test dependencies

This Compose project runs PostGIS on PostgreSQL 16 and Airflow 3.1.8 with LocalExecutor. The manual `pcn_paths` DAG publishes four reviewed NParks and URA files and computes permissions, reviews and summary assessments. The Singapore routing graph has a [separate build](../../pipelines/national.md). The stack leaves the planner, authentication and production data alone.

Run from the repository root with Docker Engine and Compose v2. The Airflow UI binds to loopback on the Docker host. PostgreSQL has no published host port. These services are optional. Follow [Run locally](../../README.md#run-locally) to start the planner.

## Start with Compose

Generate unique hexadecimal values once. Keep the same values with the database volume. Changing environment variables alone does not change initialized database passwords.

```sh
mkdir -p .temp/deps
(
  set -euC
  umask 077
  for key in POSTGRES_PASSWORD PUBLISHER_PASSWORD AIRFLOW_DB_PASSWORD VIEWER_PASSWORD
  do
    printf '%s=%s\n' "$key" "$(openssl rand -hex 24)"
  done > .temp/deps/test.env
)
```

If the file already exists, reuse it. In the same shell, define this helper for subsequent commands.

```sh
pcn_compose() { docker compose --env-file .temp/deps/test.env "$@"; }
pcn_compose config --quiet
pcn_compose up --build -d --wait
pcn_compose ps
```

Open [Airflow](http://127.0.0.1:18080/) and sign in as `operator`. Read the generated password privately in the Airflow service terminal with `cat /opt/airflow/state/passwords.json`. With the helper above use `pcn_compose exec airflow cat /opt/airflow/state/passwords.json`. This operator belongs only to Airflow. AlwaysPCN admin authentication is separate.

## Load inputs and run the DAG

Follow [Retrieve the reviewed input](../../pipelines/README.md#retrieve-the-reviewed-input) to obtain all four files and set the four file variables. A fresh provider download can fail the reviewed checksums. To check the DAG without these files, use the [local backfill test](../../pipelines/README.md#check-airflow-without-reviewed-downloads). Use the matching retained snapshots for a replay.

```sh
mkdir -p .temp/deps/inputs
cp "$TRACKS_FILE" .temp/deps/inputs/tracks.geojson
cp "$LOOP_FILE" .temp/deps/inputs/loop.geojson
cp "$URA_CONNECTORS_FILE" .temp/deps/inputs/ura-pcn.json
cp "$URA_CYCLING_FILE" .temp/deps/inputs/ura-cycle.json
```

If the four named files are already staged, start here. Transfer them into the named volume while no run is active. The image excludes local data and credentials.

```sh
tar -C .temp/deps/inputs -cf - tracks.geojson loop.geojson ura-pcn.json ura-cycle.json |
  pcn_compose exec -T airflow tar -C /opt/airflow/inputs -xf -
pcn_compose exec airflow airflow dags list
pcn_compose exec airflow airflow dags unpause pcn_paths
pcn_compose exec airflow airflow dags trigger pcn_paths
```

The first parse may take a minute. Wait for all four tasks to succeed in Airflow. A trigger acknowledgement only means the run was queued. Verify that the viewer can read the publication.

```sh
pcn_compose exec postgres psql -U viewer -d alwayspcn -c \
  "SELECT count(*) FROM pcn_segments; SELECT jsonb_array_length(pcn_paths(103.87,1.38,103.89,1.4)->'features');"
```

With the 16 December 2026 snapshots the reference counts are 9,694 segments and 140 visible features. The layer warns at 30 days and hides expired features at 90 days. Replaying identical bytes keeps the same version.

## Inspect the test registry

An optional [admin console](../../web/admin/README.md) running on the same Compose network can read the registry with the server-only `APCN_REGISTRY_DATABASE_URL` set to `postgresql://viewer:<VIEWER_PASSWORD>@postgres:5432/alwayspcn`. Supply the generated viewer password privately. The hostname `postgres` resolves inside the network. The Singapore planner continues to read its release from disk.

The publisher owns the application tables. The viewer can inspect map data and registry records. Airflow metadata lives in the separate `airflow` database. Only the database container receives the bootstrap password. The stack does not grant recovery privileges to the web app.

## Stop and restart

```sh
pcn_compose down
pcn_compose up -d --wait
```

These commands preserve volumes for input files, database, logs and Airflow credentials. The bootstrap SQL runs only when PostgreSQL initializes an empty volume. After changes to the DAG or publisher, rebuild the images. For a changed schema start a fresh test project with a different Compose project name (`-p`) and empty volumes. Stop the previous project first to free the loopback port. There is no upgrade script.
