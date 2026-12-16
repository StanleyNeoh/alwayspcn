#!/usr/bin/env bash
# Run from the repository root on a disposable Unix-socket cluster.
set -euo pipefail
umask 077
[[ ${PGHOST:?} == /* && -z ${PGSERVICE:-} && -z ${PGHOSTADDR:-} ]] || exit 2
export PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 PGDATABASE=postgres
tmp=$(mktemp -d)
src=apcn_test_$(openssl rand -hex 8)
dst=${src}_restore
created=()
cleanup() {
  for db in "${created[@]}"; do dropdb "$db" || echo "Cleanup needed: $db" >&2; done
  rm -f "$tmp/archive"
  rmdir "$tmp"
}
trap cleanup EXIT
for db in "$src" "$dst"; do
  createdb -T template0 "$db"
  created+=("$db")
done
PGDATABASE=$src python web/admin/fixture.py

documents() (
  cd web
  PGDATABASE=$1 MODE=$2 bun --no-env-file -e '
    import { Pool } from "pg";
    import { accountDocuments } from "./documents";
    import assert from "node:assert/strict";
    const pool = new Pool();
    try {
      const docs = await accountDocuments(pool);
      const workspace = { pins: ["routing"] };
      const profile = { name: "Test", kind: "Profile", plugin: "routing",
        id: "0c64899b-ea72-477a-af75-35d4c843226a", value: { weights: { pcn: 1 } } };
      if (process.env.MODE === "seed") {
        await docs.write("a", "workspace", workspace);
        await docs.write("a", "saved:" + profile.id, profile);
      }
      assert.deepEqual(await docs.read("a", "workspace"), workspace);
      assert.deepEqual(await docs.listSaved("a"), [profile]);
      assert.deepEqual(await docs.listSaved("b"), []);
    } finally { await pool.end(); }
  '
)
documents "$src" seed
pg_dump -Fc -f "$tmp/archive" "$src"
wc -c < "$tmp/archive"
time pg_restore -1 --no-owner --no-acl -d "$dst" "$tmp/archive"
documents "$dst" check

snapshot() {
  psql -XAtq -v ON_ERROR_STOP=1 -d "$1" <<'SQL'
select version, encode(sha256(source),'hex'), metadata from pcn_versions order by version;
select * from dataset_checks order by dataset, version;
select version from recoverable_paths order by version;
select pcn_paths(103,1,105,2);
SQL
}
before=$(snapshot "$src")
after=$(snapshot "$dst")
[[ -n $before && $before == "$after" ]]
echo "Restored documents and publication snapshot match"

probe() {
  psql -XAtq -v ON_ERROR_STOP=1 -d "$dst" <<SQL
begin;
$1
select case
  when doc#>>'{metadata,freshness}' = 'expired' and doc->'features' = '[]'::jsonb then 'alert: expired, hidden'
  when doc#>>'{metadata,freshness}' = 'stale' and jsonb_array_length(doc->'features') = 1 then 'alert: stale, visible'
  when doc#>>'{metadata,freshness}' = 'fresh' and jsonb_array_length(doc->'features') = 1
    and exists(select from pcn_active join recoverable_paths using(version)) then 'healthy'
  else 'alert: unavailable' end
from pcn_paths(103,1,105,2) doc;
rollback;
SQL
}
check() {
  local result
  result=$(probe "$1")
  echo "$result"
  [[ $result == "$2" ]]
}
check '' healthy
age="update pcn_versions set metadata=jsonb_set(metadata,'{accessed}',to_jsonb(current_date -"
check "$age 30));" 'alert: stale, visible'
check "$age 90));" 'alert: expired, hidden'
check 'delete from pcn_active;' 'alert: unavailable'
check '' healthy
