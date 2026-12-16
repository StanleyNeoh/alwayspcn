import pytest


def test_only_connected_shared_paths_and_no_grade_transfer():
    from pipelines.osm import build

    shared = {"highway": "cycleway", "bicycle": "yes", "foot": "designated"}
    nodes = {i: [103.90 + i / 10000, 1.39] for i in range(1, 25)}
    ways = {
        1: (dict(shared, leisure="park_connector"), [1, 2, 3, 4]),
        2: (dict(shared, bridge="yes", layer="1"), [4, 2, 5]),
        3: (dict(shared, bicycle="dismount"), [1, 6]),
        4: (dict(shared, foot="no"), [1, 7]),
        5: (dict(shared, access="private"), [1, 8]),
        6: (dict(shared, oneway="yes"), [1, 9]),
        7: (dict(shared, bridge="yes"), [1, 10]),
        8: (shared, [1, 11, 12]),
        9: (shared, [1, 13]),
        10: (shared, [1, 14]),
        11: (shared, [1, 15]),
        12: (shared, [1, 16]),
        13: (shared, [1, 17]),
        14: (dict(shared, construction="yes"), [1, 18]),
        15: (dict(shared, tunnel="yes", layer="-1"), [5, 19, 20]),
        16: (dict(shared, **{"bicycle:conditional": "no @ (Mo)"}), [1, 21]),
        17: (shared, [22, 23]),
    }
    tags = {
        11: {"barrier": "gate"},
        13: {"highway": "crossing", "crossing": "unmarked"},
        14: {"highway": "crossing", "crossing": "zebra"},
    }
    result = build(
        nodes,
        tags,
        ways,
        {9},
        [(13, "primary"), (14, "primary"), (15, "construction"), (17, "residential")],
    )
    assert set(result["nodes"]) == {
        "1",
        "2",
        "3",
        "4",
        "2@1",
        "5",
        "14",
        "16",
        "19@-1",
        "20",
    }
    edges = {(e["from"], e["to"]): e for e in result["edges"]}
    assert len(edges) == 18
    assert ("2", "5") not in edges
    assert edges["2@1", "5"]["modes"] == ["walking", "cycling"]
    assert edges["2", "1"]["attributes"]["pcn"] is True
    assert result["attributes"]["pcn"] is None
    with pytest.raises(ValueError):
        build({}, {}, {}, set(), [])


def test_unreviewed_source_cannot_replace_a_publication(tmp_path):
    from pipelines.osm import publish

    bad = tmp_path / "candidate.pbf"
    bad.write_bytes(b"replacement")
    with pytest.raises(ValueError, match="digest"):
        publish(bad, tmp_path)
    with pytest.raises(ValueError, match="digest"):
        publish(bad, tmp_path, riverbank=True)
    assert not list(tmp_path.glob("*.json"))


def test_refreshed_source_requires_new_riverbank_review(tmp_path, monkeypatch):
    import hashlib
    from datetime import date

    from pipelines.osm import SOURCE, publish

    candidate = tmp_path / "refresh.osm.pbf"
    candidate.write_bytes(b"refreshed extract")
    digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
    monkeypatch.setitem(SOURCE, "version", digest)
    monkeypatch.setitem(SOURCE, "accessed", date.today().isoformat())
    with pytest.raises(ValueError, match="Riverbank review digest"):
        publish(candidate, tmp_path, riverbank=True)
    assert not list(tmp_path.glob("*.json"))


def test_connected_publication(tmp_path):
    import hashlib
    import json
    import os
    from pathlib import Path

    from pipelines.osm import publish

    if not os.getenv("OSM_FILE"):
        pytest.skip("Set OSM_FILE to replay the reviewed PBF")
    version = publish(Path(os.environ["OSM_FILE"]), tmp_path)
    assert version == "a143402e5b6c577917528ed369b600ff3a74f9e13d53bbe8c0207f262a7ce402"
    body = json.loads((tmp_path / (version + ".json")).read_bytes())
    assert (
        version
        == body["version"]
        == hashlib.sha256(body["payload"].encode()).hexdigest()
    )
    graph = json.loads(body["payload"])
    assert graph["source"]["licence"] == "ODbL 1.0"
    assert {"2511461186", "1754669774", "8332712262"} <= graph["nodes"].keys()
    assert {"6444127778", "6444127778@1"} <= graph["nodes"].keys()
    assert "1754672451" not in graph["nodes"]
    assert all(
        e["way"] not in {301735246, 301736279, 301736464} for e in graph["edges"]
    )


def test_ingest_keeps_coincident_paths_separate_without_proposed_link():
    from pipelines.osm import build, components

    shared = {"highway": "path", "bicycle": "yes", "foot": "yes"}
    nodes = {
        i: [103.9, 1.3 + offset]
        for i, offset in enumerate([0, 0.001, 0.002, 0.002, 0.012])
    }
    ways = {
        1: (shared, [0, 1, 2]),
        2: (shared, [3, 4]),
        3: (dict(shared, proposed="yes"), [1, 4]),
    }
    inputs = {
        "nodes": nodes,
        "tags": {},
        "ways": ways,
        "restricted": set(),
        "roads": [],
    }
    graphs = list(components(**inputs))
    assert [set(graph["nodes"]) for graph in graphs] == [{"0", "1", "2"}, {"3", "4"}]
    assert build(**inputs) == graphs[0]


def test_audit_counts_each_segment_once_and_ranks_by_distance():
    from pipelines.audit import ranked
    from pipelines.osm import components

    shared = {"highway": "cycleway", "bicycle": "yes", "foot": "yes"}
    nodes = {i: [103.9, 1.3 + i / 1000] for i in (1, 2, 3, 4, 14)}
    ways = {1: (shared, [1, 2, 3]), 2: (shared, [4, 14])}
    results = ranked(
        components(nodes=nodes, tags={}, ways=ways, restricted=set(), roads=[])
    )
    assert [m for m, _ in results] == [1105.74, 221.148]


def test_component_audit_rejects_unreviewed_extract(tmp_path):
    from pipelines.audit import audit

    path = tmp_path / "unreviewed.pbf"
    path.touch()
    with pytest.raises(ValueError, match="digest"):
        audit(path)


def test_audit_reports_counts_and_saves_only_top_twenty(tmp_path, capsys):
    from pipelines.audit import report
    from pipelines.osm import build

    tags = {"highway": "path", "foot": "yes", "bicycle": "yes"}
    graph = build(
        {1: [103.9, 1.3], 2: [103.9, 1.301]}, {}, {7: (tags, [1, 2])}, set(), []
    )
    report([(110.574, graph)] * 21, tmp_path)
    assert len(list(tmp_path.glob("*.json"))) == 20
    assert "21,0.110574,2,1,1,7,1" in capsys.readouterr().out


def test_audit_quarantines_both_duplicate_segments_while_publication_fails():
    from pipelines.osm import build, components

    shared = {"highway": "path", "bicycle": "yes", "foot": "yes"}
    nodes = {i: [103.9, 1.3 + i / 1000] for i in range(4)}
    ways = {1: (shared, [0, 1, 2, 3]), 2: (shared, [2, 1])}
    inputs = {
        "nodes": nodes,
        "tags": {},
        "ways": ways,
        "restricted": set(),
        "roads": [],
    }
    with pytest.raises(ValueError, match="Duplicate"):
        build(**inputs)
    conflicts = {}
    graphs = list(components(**inputs, quarantine=conflicts))
    assert conflicts == {("1", "2"): {1, 2}}
    assert [set(g["nodes"]) for g in graphs] == [{"0", "1"}, {"2", "3"}]


def test_riverbank_publication_restores_only_reviewed_junction(tmp_path):
    import json
    import os
    from pathlib import Path

    from pipelines.osm import publish

    if not os.getenv("OSM_FILE"):
        pytest.skip("Set OSM_FILE to replay the reviewed PBF")
    version = publish(Path(os.environ["OSM_FILE"]), tmp_path, riverbank=True)
    assert version == "6eccad8ee4cebfdf963848b556953a8d2df0d178aa1b4a187a67b723df2ac7e4"
    body = json.loads((tmp_path / (version + ".json")).read_bytes())
    graph = json.loads(body["payload"])
    assert graph["expires"] == "2026-12-31"
    assert graph["source"]["processor"] == "shared-ways-riverbank-v1"
    assert "8204278386" in graph["nodes"]
    assert all(e["way"] != 952178524 for e in graph["edges"])
    assert {e["to"] for e in graph["edges"] if e["from"] == "1754672451"} == {
        "1754662917",
        "5184771938",
    }
