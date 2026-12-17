# AlwaysPCN handoff from Coolify to local Docker

**17 December 2026 · Private development and testing**

The first local task is to run the existing Compose stack end to end, then connect the Singapore planner to the resulting PostGIS publication. Keep the VPS intact until the local acceptance checks pass. No remote Git repository was configured at handoff.

## Start here

Download **`.temp/handoff/alwayspcn-local.tar.gz`** from the project root in code-server. The VPS project root is `/config/workspace/projects/alwayspcn`. Download the archive before removing or redeploying code-server. Keep it private.

The archive contains this guide, a Git bundle with the history reachable from `master`, the four reviewed NParks and URA inputs, the BBBike Singapore OSM extract, the generated graph and a checksum manifest. It excludes the VPS database directories, sessions, secrets, logs, installed dependencies and unrelated branches. This rebuilds the map from source. It does not migrate users, saved trips, Airflow history or credentials.

Use Bash on Linux, macOS or WSL2 with Docker Engine or Docker Desktop, Compose v2, Git, Bun 1.4.5, uv, OpenSSL, tar and curl. Run the first block in a fresh directory containing the download. Use `sha256sum -c SHA256SUMS` if `shasum` is unavailable. Stop if verification fails.

```bash
tar -xzf alwayspcn-local.tar.gz
cd alwayspcn-transfer
shasum -a 256 -c SHA256SUMS
git clone -b master ./alwayspcn.bundle alwayspcn
cd alwayspcn
git remote remove origin
mkdir -p .temp
cp -R ../data/. .temp/
git status -sb
git log -1 --oneline
```

The clone initially points at a local bundle. Removing that remote leaves a standalone repository. If you already transferred the repository separately, verify its revision and copy the contents of `data/` into its ignored `.temp/` directory. Avoid replacing newer local data.

**Prompt for the next local Codex session**

> Read AGENTS.md, docs/local-docker-handoff.md and ops/test/README.md. You have access to local Docker. Start the isolated AlwaysPCN test stack, run the four-source Airflow publication and verify the host Bun planner against the resulting PostGIS database and the Singapore graph. Fix any Docker-specific failures, record versions and test results, and leave the local services running. Use Bun, bunx and uv. Preserve existing volumes and unrelated containers. Keep credentials private. Do not change the VPS or deploy publicly.

## What was verified on the VPS

- The application and Compose baseline is commit `06e014f` on `master`. The handoff commit follows it. The code-server container had no Docker engine access. Compose 2.40.3 accepted the configuration. **Image builds, container startup, networking and persistence still need local Docker verification.**
- Independent native processes ran PostgreSQL 16, PostGIS 3.4.2 and Airflow 3.1.8. The Compose image targets PostGIS 3.5. Both an Airflow DAG test and a scheduler-triggered run completed all four tasks. A temporary web server with the viewer role returned the same publication version as the VPS planner.
- The VPS used code-server proxy paths, a private Unix socket and temporary Python installations. The local instructions below use direct loopback URLs, fresh passwords and persistent Docker volumes. No Docker socket mount or Coolify configuration is needed.

## 1. Start the local dependencies

From the repository root, verify the engine and CLI. Ensure host ports 18080, 55432 and 3002 are free. If a port is occupied, adjust both its mapping and client URL. On ARM machines, check image architecture support if a pull fails.

```bash
docker info --format '{{.ServerVersion}}'
docker compose version
bun --version
uv --version
```

Generate fresh test credentials **once**. Skip this block if the file already exists. Keep the same passwords with the initialized volumes. The file is ignored by Git.

```bash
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

The base [Compose file](../compose.yaml) keeps PostgreSQL on its private network. For Bun running on the host, create this local override. Bind only to loopback. The project name keeps this run separate from the default test project.

```bash
cat > .temp/host.compose.yaml <<'YAML'
services:
  postgres:
    ports:
      - "127.0.0.1:55432:5432"
YAML

pcn_compose() {
  docker compose -p alwayspcn-local --env-file .temp/deps/test.env \
    -f compose.yaml -f .temp/host.compose.yaml "$@"
}
pcn_compose config --quiet
pcn_compose up --build -d --wait
pcn_compose ps
curl -fsS http://127.0.0.1:18080/api/v2/monitor/health
```

Reuse the function in each new terminal. Check the returned metadata database, scheduler and DAG processor statuses. The PostgreSQL health check validates the viewer connection before Airflow starts. If startup fails, inspect `pcn_compose logs --tail 100 postgres airflow` privately. Avoid posting secrets or rendered Compose configuration.

## 2. Publish the overlay

The Airflow input volume starts empty. Copy the four reviewed files while no run is active. Run the following from the root in the same shell.

```bash
tar -C .temp/deps/inputs -cf - tracks.geojson loop.geojson ura-pcn.json ura-cycle.json |
  pcn_compose exec -T airflow tar -C /opt/airflow/inputs -xf -
pcn_compose exec airflow airflow dags list
```

Wait for `pcn_paths` to appear. If it stays absent, run `pcn_compose exec airflow airflow dags list-import-errors`. Open [Airflow](http://127.0.0.1:18080/) as `operator`. Read the generated password privately using `pcn_compose exec airflow cat /opt/airflow/state/passwords.json`. This account controls Airflow only.

```bash
pcn_compose exec airflow airflow dags unpause pcn_paths
pcn_compose exec airflow airflow dags trigger pcn_paths
```

A trigger queues a run. Wait for **publish_tracks**, **pcn_permissions**, **pcn_reviews** and **pcn_summary** to succeed in the UI. The DAG is manual. Check the active publication as the read-only viewer.

```bash
pcn_compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U viewer -d alwayspcn <<'SQL'
SELECT postgis_lib_version(), version FROM pcn_active;
SELECT count(*) FROM pcn_segments JOIN pcn_active USING (version);
SELECT jsonb_array_length(pcn_paths(103.87,1.38,103.89,1.4)->'features');
SELECT has_table_privilege('viewer','pcn_segments','UPDATE');
SQL
```

Expected for the supplied publication while current or stale: **9,694 active segments**, **140 features** in the sample viewport and **false** for update access. The overlay warns after 30 days and hides expired features after 90 days from source access on 16 December 2026. Replaying the same bytes does not renew access dates.

## 3. Launch the Singapore planner

The web app runs on the host. Airflow publishes the map overlays. Routing uses a separate file from OpenStreetMap. Keep the two datasets independent.

```bash
(cd web && bun install --frozen-lockfile)
(
  set -eu
  source .temp/deps/test.env
  export PCN_DATABASE_URL="postgres://viewer:${VIEWER_PASSWORD}@127.0.0.1:55432/alwayspcn"
  export APCN_GRAPH_DIRECTORY="$PWD/.temp/singapore"
  version=$(cat "$APCN_GRAPH_DIRECTORY/version")
  test -s "$APCN_GRAPH_DIRECTORY/$version.json"
  export ALWAYSPCN_PUBLIC_GRAPH="$version"
  export ALWAYSPCN_PUBLIC_AREA=singapore
  cd web
  PORT=3002 bun run dev
)
```

Open [AlwaysPCN](http://127.0.0.1:3002/) and follow the [product guide](product-guide.md). Leave the server running. No Google credentials are required for guest planning. The app admin URL is [localhost:3002/admin](http://127.0.0.1:3002/admin). HTTP 401 is expected without an administrator session. [Google account configuration](../web/accounts.md) is optional and separate. The proposed environment-based root login has **not** been implemented.

The supplied graph version is `8e049f29ac2bed3159b069bfc22c5c7ed8337517a0ef341bf8621e222262baeb`. It expires **15 January 2027 UTC**. To reproduce the reviewed build before expiry, use a separate output directory and compare the digest.

```bash
uv run pipelines/national.py .temp/Singapore.osm.pbf .temp/rebuilt
```

If the review window has passed, obtain and review a fresh source before updating manifests and rebuilding. Keep the expiry and checksum checks in place. See [routing data](../pipelines/national.md), [overlay inputs](../pipelines/README.md) and [OSM source and attribution](research/osm-trial-rights.md).

## 4. Local acceptance and shutdown

In a second terminal at the repository root, run these checks with the web app still running.

```bash
curl -fsS 'http://127.0.0.1:3002/api/pcn?bbox=103.87,1.38,103.89,1.4' |
  bun -e 'console.log((await Bun.stdin.json()).features.length)'
(cd web && bunx tsc && bun test)
uvx --from playwright==1.66.0 playwright install chromium --only-shell
(cd web && uv run routing/browser.py)
uv run docs/research/routing/browser.py http://127.0.0.1:3002/
```

- Confirm the HTTP count matches SQL. Inspect an existing and a planned connector on the map.
- Choose two arbitrary pins outside the northeast, calculate walking and cycling routes and compare **Prefer PCN** and **Prefer riding**. Earlier presets indicate a missing Singapore environment variable. Restart Bun after changing settings.
- The real browser replay compares local, cached and explicitly consented server results. Tests with optional fixtures can skip. Record skips, failures and hardware-specific findings.
- With the helper from step 1, run `pcn_compose down` and `pcn_compose up -d --wait`. Recheck SQL and Airflow history without republishing. Preserve the volumes. Bootstrap SQL runs only on an empty database volume.
- To stop later, use Ctrl+C for Bun and `pcn_compose down` for the local project. Keep the transfer archive until the local setup and backup are verified.

## After the move

Follow [AGENTS.md](../AGENTS.md), the [issue tracker](agents/issue-tracker.md), [delivery plan](../.scratch/alwayspcn/map.md) and [ADR 0009](adr/0009-implement-mapping-and-routing-as-plugins.md). Mapping and Routing remain plugins using public contracts. At handoff, 42 of 45 tickets were resolved. Tickets 26, 30 and 31 still need device, field and release evidence. The planner remains a private trial with navigation disabled. See [release evidence](research/release.md) and the [Compose reference](../ops/test/README.md).
