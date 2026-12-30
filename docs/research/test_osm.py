import pytest


def test_only_connected_shared_paths_and_no_grade_transfer():
    from docs.research.osm import build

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


def test_ingest_keeps_coincident_paths_separate_without_proposed_link():
    from docs.research.osm import build, components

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
    from docs.research.audit import ranked
    from docs.research.osm import components

    shared = {"highway": "cycleway", "bicycle": "yes", "foot": "yes"}
    nodes = {i: [103.9, 1.3 + i / 1000] for i in (1, 2, 3, 4, 14)}
    ways = {1: (shared, [1, 2, 3]), 2: (shared, [4, 14])}
    results = ranked(
        components(nodes=nodes, tags={}, ways=ways, restricted=set(), roads=[])
    )
    assert [m for m, _ in results] == [1105.74, 221.148]


def test_component_audit_rejects_unreviewed_extract(tmp_path):
    from docs.research.audit import audit

    path = tmp_path / "unreviewed.pbf"
    path.touch()
    with pytest.raises(ValueError, match="digest"):
        audit(path)


def test_audit_reports_counts_and_saves_only_top_twenty(tmp_path, capsys):
    from docs.research.audit import report
    from docs.research.osm import build

    tags = {"highway": "path", "foot": "yes", "bicycle": "yes"}
    graph = build(
        {1: [103.9, 1.3], 2: [103.9, 1.301]}, {}, {7: (tags, [1, 2])}, set(), []
    )
    report([(110.574, graph)] * 21, tmp_path)
    assert len(list(tmp_path.glob("*.json"))) == 20
    assert "21,0.110574,2,1,1,7,1" in capsys.readouterr().out


def test_audit_quarantines_both_duplicate_segments_while_publication_fails():
    from docs.research.osm import build, components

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
