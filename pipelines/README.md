For the default Singapore map, use the [network refresh and operations guide](../docs/network-operations.md). It covers seven public inputs, an optional local guide, daily checks, independent source expiry and rollback.

The following PostGIS and Airflow instructions reproduce earlier reviewed publications and trials. See [pinned Singapore planning](national.md) for the earlier OSM build.

# Publish NParks Tracks

Use the [reviewed sample](../docs/research/catalogue.md) from [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view), accessed 16 December 2026 under the [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence). Keep the original GeoJSON bytes. A new download can differ. Review rights, schema and coverage before changing the hash and access date in [the operational definition](tracks.json). This manual local trial accepts only the reviewed file. No provider polling or automated rights verification.

### Retrieve the reviewed input

From the repository root, run these commands with curl and jq. The temporary download URL is short-lived. The public endpoint can rate-limit requests. On 16 December 2026, an anonymous download returned 25,252,264 bytes matching the reviewed hash. A mismatch means the source has changed. Review a replacement separately before publishing it.

```sh
export TRACKS_FILE="$(mktemp -d)/tracks.geojson"
url=$(curl -fsS https://api-open.data.gov.sg/v1/public/api/datasets/d_306cc1018cb733346681883ee6d73054/poll-download | jq -er '.data.url')
curl -fsSL "$url" -o "$TRACKS_FILE"
printf '%s  %s\n' "$(jq -r .sha256 pipelines/tracks.json)" "$TRACKS_FILE" | sha256sum -c -
```

For the current map, also download the reviewed [NParks Park Connector Loop](https://data.gov.sg/datasets/d_a69ef89737379f231d2ae93fd1c5707f/view) from the same access date under the same licence. Omitting this file publishes the original Tracks-only view. Use both inputs to reproduce Punggol.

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

### Run the publisher

From the repository root, set libpq environment variables for a local PostgreSQL database with PostGIS enabled in public. Set TRACKS_FILE to the absolute GeoJSON path. Tests use isolated schemas and need schema creation privileges.

```sh
uv venv --python 3.12 /tmp/pcn-publication
source /tmp/pcn-publication/bin/activate
uv pip install 'psycopg[binary]==3.3.10' pytest
psql -v ON_ERROR_STOP=1 -f pipelines/publication.sql
python -m pytest -q pipelines
python -m pipelines.publication "$TRACKS_FILE" "${LOOP_FILE:-}" "${URA_CONNECTORS_FILE:-}" "${URA_CYCLING_FILE:-}"
```

Airflow needs the same database environment and source path on the task worker. The following runs the manual DAG locally with isolated orchestration metadata.

```sh
uv pip install apache-airflow==3.1.8
export PYTHONPATH="$PWD" AIRFLOW_HOME="$(mktemp -d)"
export AIRFLOW__CORE__LOAD_EXAMPLES=False AIRFLOW__CORE__DAGS_FOLDER="$PWD/pipelines/dags"
airflow db migrate
airflow dags test pcn_paths
```

After the command exits, query PostgreSQL directly. No Airflow process or Python runtime is required for reads.

```sh
printf '{' > "$AIRFLOW_HOME/broken.geojson"
python -m pipelines.publication "$AIRFLOW_HOME/broken.geojson"  # expect checksum rejection
psql -c "select p->'metadata', jsonb_array_length(p->'features') from pcn_paths(103,1,105,2) p"
```

## Reader contract

Use `pcn_paths(west,south,east,north[,tolerance])` with validated WGS84 viewport bounds and optional nonnegative simplification tolerance in degrees (default zero). Returns SQL NULL before first publication, then a GeoJSON FeatureCollection with registry metadata. A feature has a clipped line or multiline, numeric ID scoped to the version, name, pathType, walking and cycling (Y, N or null for unknown). Show attribution, source link, access date and licence link with the layer. No routing inference.

Tracks keep their source OBJECTID. Loop records have `properties.source = "loop"`, the loop name in pathType and null permissions. Their API ID is 2³¹ + OBJECTID. PostGIS stores them under negative keys so they draw first. Both definitions determine the version. The Loop bytes are retained in pcn_loop_sources. Display both attribution links with the shared date and licence. [Coverage and limitations](../docs/research/gate.md#punggol-coverage-review).

Reapply publication.sql on existing installations to widen segment IDs. URA connector and cycling IDs add 2³² and 2³³ respectively to OBJECTID. The publisher retains raw files in pcn_plan_sources and leaves permissions null. Reapply the SQL before publishing with exact_plan_v1. Identical whole geometries within a URA class share the lowest display ID and list original OBJECTIDs in sourceIds. Source and pathType reflect CLASSIFCTN or PRP_STATUS, except that identical cycling lines with both statuses become CONFLICT. See the [overlap replay](../docs/research/pcn-status-sources.md#overlap-experiment-and-display-decision). The [Master Plan comparison](../docs/research/gate.md#master-plan-comparison) documents interpretation. Display every source link.

For this demo, warn at 30 days from source access and withhold features at 90 days. These are local policy choices. Replaying the same file does not renew it. Version identity hashes the sorted definition including the reviewed source digest. Advance the processor identifier and supported version check when changing transformation or validation semantics. The original bytes, metadata and spatial rows are committed with the active pointer. Historical snapshots are retained locally.

## Verification on 16 December 2026

Local execution and Airflow 3.1.8 DAG test run `manual__2026-12-16T05:02:46.303953+00:00` returned version `1c672d4c1fa0432c4d9b70c88fffc7687796bd38ec5eb182a6640a3065fb3778`. Of 15,425 source features, 2,765 were connectors, 357 prohibited cycling and 19 had unknown cycling status. After a checksum rejection with Airflow stopped, both full and simplified reads still returned 2,765 connectors. The synthetic replay test also supplies matching fixture hashes to exercise parser rejection and transaction rollback on malformed geometry.

## Reviewed sections

Reapply publication.sql before publishing to add the nullable review column. The CLI and Airflow read [sections.json](sections.json) for each supplied Loop or Master Plan snapshot. This separate file pins original dataset hashes and OBJECTIDs. Its applicable entries participate in the publication hash. A mismatch, missing representative ID, duplicate assignment or invalid status rejects the transaction. Reassess entries against new source versions and check for newer announcements before changing the digest. See the [review record](../docs/research/pcn-status-sources.md#section-review). The original files, classifications, geometry and permissions are unchanged.

## Incremental PCN assessments

Reapply `publication.sql` to add the assessment tables. The publisher command above
also refreshes three internal reports. Existing PCN snapshots can seed the reports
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

## Local Lornie routing trial

Follow the [limited decision](../docs/research/gate.md#revised-decision-for-14--16-december-2026).
Apply publication.sql and publish the reviewed Tracks input as above. This manual
step reads only the retained Tracks bytes of the active publication. Loop and URA
are never graph inputs, even when present in the parent snapshot.

```sh
python -m pipelines.graph
TRACKS_FILE="$TRACKS_FILE" python -m pytest -q pipelines/test_graph.py
# Configure PCN_DATABASE_URL for the web server as in web/pcn/README.md.
cd web
bun install --frozen-lockfile
TEST_ROUTING_GRAPH=yes bun test routing/graph.test.ts
```

[Review and corrections](lornie.json) pin the digest, original zero-based inclusive
vertex range and bidirectional use. Record verified closures as lower vertex
indices in closed, blocking each adjacent pair both ways. Update evidence with
each correction. Rebuild to activate a change or replay an earlier eligible
review. Source geometry remains in pcn_versions. No inference at coincident
points. Synthetic junctions require an explicit shared name, grade and identical
coordinates. Unknown and denied permissions never grant access.

The routing.v1 package contains required WGS84 nodes (longitude first), directed
edges with permitted modes and EPSG:3414 lengths in metres, and a graph-wide
optional PCN attribute from Tracks PARK_TYPE when compatible. All share one
SHA-256 over UTF-8 payload text. Versioning includes the review, processor and
parent publication. The transaction replaces a single pointer after validation.
An invalid replacement leaves the last eligible package available. For this
trial the graph expires at the Tracks warning threshold (30 days after access).
A failed build cannot communicate an urgent closure. Suspend the trial if
access is disputed.

GET api/graph and serverGraph() both read routing_graph() independently of
Airflow. Pass the original response text to decodeGraph on download and reuse.
The checksum detects corruption. It does not authenticate the publisher.
Keep this local. Always show the linked [NParks Tracks](https://data.gov.sg/datasets/d_306cc1018cb733346681883ee6d73054/view)
credit, access date (16 December 2026), [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence)
and warning, including for cached data. No endorsement or public release.

Tracks-only replay on 16 December 2026 produced
`020c0ced6d62669569a6a6026e0e5bd3ef0b78aa2566be0fd9ea4adbd99d6faa`.
Bun decoded the same 4,118-byte uncompressed handler response as the server
reader. Both modes cover only OBJECTID 15200 vertices 9–18, 656.10 m over
nine pairs and 18 directed edges. No approaches, field checks or live closures.

## Northeast routing trial

Use an isolated PostGIS database with the reviewed four-source publication above. Check PGDATABASE before running the publisher. The default graph command still builds Lornie alone. This opt-in variant includes seven more [reviewed records](northeast.json) from the same pinned Tracks snapshot. The [gate](../docs/research/gate.md#northeast-trial--16-december-2026) lists exclusions. Each parts array specifies a complete traversal in source orientation. Part boundaries must match exactly. Closures use segment indices in that assembled order. Only named junctions with matching grade and coordinates join records. Graph defaults mark Tracks connectors. Park edges override pcn to false. Unknown attribute schemas drop both defaults and overrides.

```sh
python -m pipelines.graph --northeast
TRACKS_FILE="$TRACKS_FILE" python -m pytest -q pipelines/test_graph.py
```

Use a separate PCN_DATABASE_URL for the read-only trial role. In addition to the [display grants](../web/pcn/README.md#local-database-access), grant SELECT on routing_active and routing_versions and execute access to routing_graph(). Keep that URL in the process environment when starting the server and running the checks.

```sh
cd web
bun install --frozen-lockfile
TEST_ROUTING_GRAPH=1 TEST_NORTHEAST=1 bun test routing/graph.test.ts
TEST_NORTHEAST=1 uv run mapping/trial.py
PORT=3001 bun run dev
```

The 16 December 2026 trial produced graph c336dce8db37ff9345a1735a2ed3eebcf7ebc5ae1b98ad7395903f9441b5bcbf from display version 4390dd8c93faae95906a882f1029559961e2b4d995c9045b1d065d540e121dd6. It has 582 nodes, 1,152 directed edges and seven components, with about 4,445 m counted once per bidirectional segment including Lornie. The graph endpoint returned 165,584 bytes. Use [the examples](../docs/prototype/README.md#northeast-review--ticket-32) to check both profiles. Closing the trial process leaves the original service unchanged.

## Connected northeast research build

Separate opt-in publication for [ticket 33](../docs/research/connected.md). Obtain the reviewed [BBBike extract](osm.json) as OSM_FILE. The upstream filename changes contents over time. A new digest or expired review requires a fresh assessment. Run from the repository root within the review window.

```sh
export APCN_GRAPH_DIRECTORY="$PWD/.temp/connected"
ALWAYSPCN_PUBLIC_GRAPH="$(uv run pipelines/osm.py "$OSM_FILE" "$APCN_GRAPH_DIRECTORY")" || exit 1
export ALWAYSPCN_PUBLIC_GRAPH
```

The command verifies the PBF, then atomically writes a versioned file in a dedicated directory. Run the reader as the same user. Keep previous versions while results remain valid. This independent experiment leaves Airflow and PostGIS publications untouched. See [distribution checks](../docs/research/osm-trial-rights.md).

The optional [riverbank experiment](../docs/research/sengkang.md#rebuild) adds `--riverbank` to the command above. The [reviewed correction](riverbank.json) is scoped to the pinned extract and expires independently. The original build and national component audit retain the junction block.
