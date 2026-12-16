import json
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest

from pipelines.publication import TRACKS, publish

BOUNDS = (103, 1, 105, 2)


@pytest.fixture
def db():
    with psycopg.connect() as conn:
        schema = "test_" + uuid4().hex
        conn.execute(f"create schema {schema}")
        conn.execute(f"set local search_path to {schema}, public")
        conn.execute(Path(__file__).with_name("publication.sql").read_text())
        yield conn
        conn.rollback()


def feature(id, park_type="Park Connector"):
    return {
        "type": "Feature",
        "geometry": {"type": "LineString", "coordinates": [[103.6, 1.3], [103.8, 1.3]]},
        "properties": {
            "OBJECTID": id,
            "PARK_TYPE": park_type,
            "PARK": "Test PC",
            "TYPE": "Footpath",
            "ALLOW_WALKING": "Y",
            "ALLOW_CYCLING": None,
        },
    }


def sample(*features):
    return json.dumps({"type": "FeatureCollection", "features": features}).encode()


def ingest(db, data, **changes):
    changes.setdefault(
        "accessed", db.execute("select current_date").fetchone()[0].isoformat()
    )
    definition = dict(TRACKS, sha256=sha256(data).hexdigest(), **changes)
    return publish(db, data, definition)


def read(db, bounds=BOUNDS):
    return db.execute("select pcn_paths(%s,%s,%s,%s)", bounds).fetchone()[0]


def test_publication_identifies_source_and_preserves_unknown_permission(db):
    data = sample(feature(10, "Park"), feature(11))
    version = ingest(db, data)
    result = read(db)
    assert result["type"] == "FeatureCollection"
    assert len(result["features"]) == 1
    path = result["features"][0]
    assert path["id"] == 11
    assert path["geometry"] == feature(11)["geometry"]
    assert path["properties"] == {
        "name": "Test PC",
        "walking": "Y",
        "cycling": None,
        "pathType": "Footpath",
    }
    meta = result["metadata"]
    assert meta["version"] == version
    assert meta["lineage"]["sha256"] == sha256(data).hexdigest()
    assert meta["assessment"]["unknownCycling"] == 1
    assert meta["schema"] == "pcn.v1"
    assert meta["attribution"] == "NParks Tracks"
    assert meta["licenceUrl"] == "https://data.gov.sg/open-data-licence"


def test_replay_is_idempotent_and_unapproved_changes_do_not_replace_publication(db):
    data = sample(feature(1))
    ingest(db, data)
    original = read(db)
    ingest(db, data)
    for change in [
        {"accessed": "invalid"},
        {"warnDays": True},
        {"warnDays": 1.5},
        {"expireDays": 90.5},
        {"expireDays": 2**31},
        {"schema": "pcn.v2"},
        {"licence": ""},
        {"uses": ["retain", "transform", "display"]},
        {"sha256": "unreviewed"},
    ]:
        with pytest.raises(ValueError):
            publish(db, data, {**TRACKS, "sha256": sha256(data).hexdigest(), **change})
    assert read(db) == original


def test_malformed_replacement_leaves_last_valid_publication(db):
    ingest(db, sample(feature(1)))
    original = read(db)
    malformed = feature(3)
    malformed["geometry"] = {"type": "Point", "coordinates": [103.8, 1.3]}
    invalid = feature(4)
    invalid["properties"]["ALLOW_CYCLING"] = "?"
    for data in [sample(feature(2), malformed), sample(invalid), sample(), b"{"]:
        with pytest.raises((ValueError, psycopg.Error)):
            ingest(db, data)
        assert read(db) == original


def test_viewport_clips_and_simplifies(db):
    path = feature(1)
    path["geometry"]["coordinates"].insert(1, [103.7, 1.30001])
    ingest(db, sample(path))
    assert read(db, (103, 1, 103.2, 1.2))["features"] == []
    clipped = db.execute("select pcn_paths(103.65,1,103.75,2,0.001)").fetchone()[0]
    line = clipped["features"][0]["geometry"]["coordinates"]
    assert [point[0] for point in line] == [103.65, 103.75]


def test_freshness_uses_source_access_date_even_after_replay(db):
    for age, status in [(0, "fresh"), (30, "stale"), (90, "expired")]:
        accessed = db.execute("select current_date - %s::int", (age,)).fetchone()[0]
        ingest(db, sample(feature(1)), accessed=accessed.isoformat())
        result = read(db)
        assert result["metadata"]["freshness"] == status
        assert bool(result["features"]) == (status != "expired")


def test_loop_supplement_preserves_both_sources_and_never_infers_access(db):
    from pipelines.publication import LOOP

    tracks = sample(feature(1), feature(2, "Park"))
    original = ingest(db, tracks)
    line = feature(1)
    line["properties"] = {
        "OBJECTID": 1,
        "PARK": "Punggol Park Connector",
        "PCN_LOOP": "North Eastern Riverine Loop",
    }
    loops = sample(line)
    today = db.execute("select current_date").fetchone()[0].isoformat()
    base = dict(TRACKS, accessed=today, sha256=sha256(tracks).hexdigest())
    supplement = dict(LOOP, accessed=today, sha256=sha256(loops).hexdigest())
    version = publish(db, tracks, base, loops, supplement)
    assert version != original
    result = read(db)
    assert result["metadata"]["supplement"] == supplement
    reference, track = result["features"]
    assert reference["id"] != track["id"] == 1
    assert reference["properties"] == {
        "name": "Punggol Park Connector",
        "pathType": "North Eastern Riverine Loop",
        "walking": None,
        "cycling": None,
        "source": "loop",
    }
    assert track["properties"]["walking"] == "Y"
    with pytest.raises(ValueError):
        publish(db, tracks, base, loops + b" ", supplement)
    assert read(db) == result


def test_master_plan_keeps_connector_and_cycling_status_separate(db):
    from pipelines.publication import URA

    def line(i, **fields):
        result = {**feature(i), "properties": {"OBJECTID": i, **fields}}
        result["geometry"]["coordinates"][0][1] += i / 100
        return result

    tracks = sample(feature(1))
    files = {
        "connectors": sample(
            line(1, CLASSIFCTN="PCN"),
            line(2, CLASSIFCTN="RIR"),
            line(3, CLASSIFCTN="RAIL CORRIDOR"),
        ),
        "cycling": sample(
            line(1, PRP_STATUS="EXISTING"), line(2, PRP_STATUS="PLANNED")
        ),
    }
    today = db.execute("select current_date").fetchone()[0].isoformat()
    base = dict(TRACKS, accessed=today, sha256=sha256(tracks).hexdigest())
    definitions = {
        k: dict(URA[k], accessed=today, sha256=sha256(data).hexdigest())
        for k, data in files.items()
    }
    publish(db, tracks, base, plan=files, definitions=definitions)
    result = read(db)
    assert result["metadata"]["plan"] == definitions
    features = result["features"]
    assert len({f["id"] for f in features}) == len(features) == 6
    assert features[-1]["id"] == 1
    assert {f["properties"]["source"] for f in features[:-1]} == {
        "PCN",
        "RIR",
        "RAIL CORRIDOR",
        "EXISTING",
        "PLANNED",
    }
    for f in features[:-1]:
        assert f["properties"]["walking"] is f["properties"]["cycling"] is None
    with pytest.raises(ValueError):
        publish(
            db, tracks, base, plan={**files, "cycling": b"{}"}, definitions=definitions
        )
    assert read(db) == result


def test_plan_reconciles_exact_repeats_and_quarantines_conflicting_status(db):
    from pipelines.publication import URA

    def route(i, status, y, reverse=False):
        line = feature(i)
        line["properties"] = {"OBJECTID": i, "PRP_STATUS": status}
        coords = [[103.6, y], [103.8, y]]
        line["geometry"]["coordinates"] = coords[::-1] if reverse else coords
        return line

    tracks = sample(feature(1))
    pc = feature(1)
    pc["properties"] = {"OBJECTID": 1, "CLASSIFCTN": "PCN"}
    files = {
        "connectors": sample(pc),
        "cycling": sample(
            route(9, "PLANNED", 1.3),
            route(5, "EXISTING", 1.3, True),
            route(3, "EXISTING", 1.30001),
            route(4, "EXISTING", 1.30001, True),
        ),
    }
    today = db.execute("select current_date").fetchone()[0].isoformat()
    base = dict(TRACKS, accessed=today, sha256=sha256(tracks).hexdigest())
    definitions = {
        k: dict(URA[k], accessed=today, sha256=sha256(data).hexdigest())
        for k, data in files.items()
    }
    publish(db, tracks, base, plan=files, definitions=definitions)
    features = read(db)["features"]
    assert len(features) == 4
    merged = {
        f["properties"]["source"]: f["properties"]["sourceIds"]
        for f in features
        if "sourceIds" in f["properties"]
    }
    assert merged == {"CONFLICT": [5, 9], "EXISTING": [3, 4]}


def test_section_review_is_pinned_and_cannot_leak_to_neighbours(db):
    tracks = sample(feature(1))
    loops = sample(
        *[
            {
                "type": "Feature",
                "geometry": feature(i)["geometry"],
                "properties": {"OBJECTID": i, "PARK": "Same name", "PCN_LOOP": "Loop"},
            }
            for i in (1, 2)
        ]
    )
    today = db.execute("select current_date").fetchone()[0].isoformat()
    from pipelines.publication import LOOP

    base = dict(TRACKS, accessed=today, sha256=sha256(tracks).hexdigest())
    supplement = dict(LOOP, accessed=today, sha256=sha256(loops).hexdigest())
    original = publish(db, tracks, base, loops, supplement)
    review = {
        "dataset": "loop",
        "sha256": supplement["sha256"],
        "ids": [1],
        "status": "existing",
        "title": "Reviewed section",
        "note": "Opened in 2010",
        "checked": today,
        "url": "https://pcn.nparks.gov.sg/example",
    }
    version = publish(db, tracks, base, loops, supplement, reviews=[review])
    assert version != original
    result = read(db, (103.65, 1, 103.75, 2))
    tagged = [f for f in result["features"] if "review" in f["properties"]]
    assert len(tagged) == 1
    assert tagged[0]["properties"]["review"] == review
    assert tagged[0]["properties"]["source"] == "loop"
    assert tagged[0]["properties"]["cycling"] is None
    for change in (
        {"sha256": "stale"},
        {"ids": [3]},
        {"status": "open"},
        {"url": "javascript:alert(1)"},
        {"ids": [1, 1]},
    ):
        with pytest.raises(ValueError):
            publish(db, tracks, base, loops, supplement, reviews=[{**review, **change}])
        assert read(db)["metadata"]["version"] == version


def test_dependency_depth_and_preflight():
    from pipelines.refresh import levels

    source = {"schema": "v1", "dependencies": {}}
    a = {"schema": "v2", "dependencies": {"source": "v1"}}
    b = {"schema": "v3", "dependencies": {"source": "v1", "a": "v2"}}
    assert levels({"b": b, "a": a, "source": source, "other": source}) == {
        "source": 1,
        "other": 1,
        "a": 2,
        "b": 3,
    }
    for invalid in [
        {"a": a},
        {"a": a, "source": dict(source, schema="v2")},
        {"a": a, "source": dict(source, dependencies={"a": "v2"})},
    ]:
        with pytest.raises(ValueError):
            levels(invalid)


def test_only_changed_attributes_propagate_to_assessment(db):
    from pipelines.refresh import current, refresh

    first = ingest(db, sample(feature(1)))
    assert set(refresh(db)) == {"pcn_permissions", "pcn_reviews", "pcn_summary"}
    reviews = current(db, "pcn_reviews")
    permissions = current(db, "pcn_permissions")
    assert permissions["inputs"] == {"pcn_paths": first}
    assert permissions["data"] == {"unknown": 1, "prohibited": 0, "allowed": 0}
    updated = feature(1)
    updated["properties"]["LAST_EDITED"] = "2026-12-16"
    ingest(db, sample(updated))
    assert refresh(db) == []
    updated["properties"]["ALLOW_CYCLING"] = "N"
    last = ingest(db, sample(updated))
    assert refresh(db) == ["pcn_permissions", "pcn_summary"]
    assert current(db, "pcn_reviews") == reviews
    permissions = current(db, "pcn_permissions")
    assert permissions["inputs"] == {"pcn_paths": last}
    summary = current(db, "pcn_summary")
    assert summary["inputs"] == {
        "pcn_permissions": permissions["version"],
        "pcn_reviews": reviews["version"],
    }
    assert summary["data"] == {"connectors": 1, "knownCycling": 1, "reviewed": 0}


def test_recipe_changes_force_and_retry_preserve_equal_descendants(db):
    from pipelines.refresh import DEFINITIONS, current, refresh

    ingest(db, sample(feature(1)))
    refresh(db)
    summary = current(db, "pcn_summary")
    definitions = DEFINITIONS.copy()
    name = "pcn_permissions"
    for change in (
        {"processorVersion": 2},
        {"validation": "counts.v2"},
        {"config": {"minimum": 1}},
    ):
        definitions[name] = {**definitions[name], **change}
        assert refresh(db, definitions) == [name]
        assert refresh(db, definitions) == []
    before = current(db, name)
    assert refresh(db, definitions, force={name}) == [name]
    assert current(db, name) == before
    assert current(db, "pcn_summary") == summary
    definitions[name] = dict(definitions[name], config={"minimum": 2})
    with pytest.raises(ValueError):
        refresh(db, definitions)
    assert current(db, name) == before


def test_strict_summary_waits_for_same_access_date_without_blocking_other_work(db):
    from pipelines.refresh import DEFINITIONS, current, refresh

    yesterday = db.execute("select current_date-1").fetchone()[0].isoformat()
    ingest(db, sample(feature(1)), accessed=yesterday)
    refresh(db)
    previous = current(db, "pcn_summary")
    ingest(db, sample(feature(1), feature(2)))
    strict = {
        **DEFINITIONS,
        "pcn_summary": dict(DEFINITIONS["pcn_summary"], sameAccess=True),
    }
    assert refresh(db, strict, targets={"pcn_permissions"}) == ["pcn_permissions"]
    assert refresh(db, strict, targets={"pcn_summary"}) == []
    assert current(db, "pcn_summary") == previous
    assert refresh(db, strict) == ["pcn_reviews", "pcn_summary"]
    assert current(db, "pcn_summary")["definition"]["sameAccess"]
    assert (
        current(db, "pcn_permissions")["accessed"]
        == current(db, "pcn_reviews")["accessed"]
    )


def test_review_lineage_survives_tracks_refresh(db):
    from pipelines.publication import LOOP
    from pipelines.refresh import current, refresh

    today = db.execute("select current_date").fetchone()[0].isoformat()
    loop = feature(2)
    loop["properties"]["PCN_LOOP"] = "Loop"
    loops = sample(loop)
    supplement = dict(LOOP, accessed=today, sha256=sha256(loops).hexdigest())
    review = {
        "dataset": "loop",
        "sha256": supplement["sha256"],
        "ids": [2],
        "status": "existing",
        "title": "Reviewed",
        "note": "Opened",
        "checked": today,
        "url": "https://pcn.nparks.gov.sg/example",
    }
    for tracks in (sample(feature(1)), sample(feature(1), feature(3))):
        base = dict(TRACKS, accessed=today, sha256=sha256(tracks).hexdigest())
        publish(db, tracks, base, loops, supplement, reviews=[review])
        refresh(db)
        assert current(db, "pcn_summary")["data"]["reviewed"] == 1
        assert (
            current(db, "pcn_reviews")["inputs"]["section_reviews"]
            == sha256(json.dumps([review], sort_keys=True).encode()).hexdigest()
        )


def test_pending_work_coalesces_and_urgent_refresh_publishes_immediately(db):
    from pipelines.refresh import current, refresh

    ingest(db, sample(feature(1)))
    last = ingest(db, sample(feature(1), feature(2)))
    assert len(refresh(db)) == 3
    assert current(db, "pcn_permissions")["inputs"]["pcn_paths"] == last
    tracks = sample(feature(3))
    today = db.execute("select current_date").fetchone()[0].isoformat()
    base = dict(TRACKS, accessed=today, sha256=sha256(tracks).hexdigest())
    publish(db, tracks, base, urgent=True)
    assert current(db, "pcn_summary")["data"]["connectors"] == 1
    assert refresh(db) == []


def test_change_committed_during_processing_is_rechecked():
    from pipelines.refresh import PROCESSORS, current, refresh

    schema = "test_" + uuid4().hex
    with psycopg.connect(autocommit=True) as worker, psycopg.connect() as writer:
        worker.execute(f"create schema {schema}")
        try:
            for db in (worker, writer):
                db.execute(f"set search_path to {schema}, public")
            worker.execute(Path(__file__).with_name("publication.sql").read_text())
            ingest(writer, sample(feature(1)))
            writer.commit()

            def permissions(values):
                if values[0] == 1:
                    ingest(writer, sample(feature(1), feature(2)))
                    writer.commit()
                return PROCESSORS["permissions"](values)

            refresh(worker, processors={**PROCESSORS, "permissions": permissions})
            assert current(worker, "pcn_summary")["data"]["connectors"] == 2
            assert refresh(worker) == []
        finally:
            writer.rollback()
            worker.execute(f"drop schema {schema} cascade")


def test_summary_rechecks_direct_publications_during_work(db):
    from pipelines.refresh import PROCESSORS, current, refresh

    ingest(db, sample(feature(1)))
    refresh(db, targets={"pcn_permissions", "pcn_reviews"})
    ingest(db, sample(feature(1), feature(2)))

    def summary(values):
        refresh(db, targets={"pcn_permissions"})
        return PROCESSORS["summary"](values)

    refresh(db, targets={"pcn_summary"}, processors={**PROCESSORS, "summary": summary})
    assert current(db, "pcn_summary")["data"]["connectors"] == 2


def test_backfill_keeps_live_publications_and_blocks_invalid_inputs(db):
    from pipelines.refresh import backfill, current, refresh

    historical = ingest(db, sample(feature(1)))
    live = ingest(db, sample(feature(2), feature(3)))
    refresh(db)
    assert backfill(db, historical)["data"]["connectors"] == 1
    assert current(db, "pcn_summary")["data"]["connectors"] == 2
    assert read(db)["metadata"]["version"] == live
    for patch in [
        '{"schema":"obsolete"}',
        '{"uses":["display"]}',
        '{"accessed":"2000-01-01"}',
        '{"plan":{"cycling":{}}}',
    ]:
        with db.transaction(force_rollback=True):
            db.execute(
                "update pcn_versions set metadata=metadata||%s::jsonb where version=%s",
                (patch, historical),
            )
            with pytest.raises(ValueError):
                backfill(db, historical)
