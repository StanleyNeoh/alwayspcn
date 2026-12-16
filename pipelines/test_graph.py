from pipelines.graph import compile_graph


def test_only_explicit_access_in_reviewed_direction(db):
    lines = {
        1: {"points": [[103.8, 1.3], [103.81, 1.3]], "walking": "Y", "cycling": None},
        2: {"points": [[103.81, 1.3], [103.82, 1.3]], "walking": "N", "cycling": "Y"},
    }
    graph = compile_graph(
        db,
        lines,
        [
            {"track": 1, "direction": "forward"},
            {"track": 2, "direction": "reverse"},
        ],
    )
    assert [(e["from"], e["to"], e["modes"]) for e in graph["edges"]] == [
        ("1:0", "1:1", ["walking"]),
        ("2:1", "2:0", ["cycling"]),
    ]


def test_crossings_require_reviewed_junctions_at_same_grade_and_skip_closures(db):
    lines = {
        i: {
            "points": [[103.8, 1.3], [103.81, 1.3 + i * 0.01]],
            "walking": "Y",
            "cycling": "Y",
        }
        for i in range(4)
    }
    reviews = [
        {
            "track": i,
            "direction": "both",
            "grade": int(i == 2),
            "junctions": {"0": "crossing"},
            "closed": [0] if i == 3 else [],
        }
        for i in lines
    ]
    graph = compile_graph(db, lines, reviews)
    assert len(graph["edges"]) == 6
    a, b, bridge = graph["edges"][::2]
    assert a["from"] == b["from"] != bridge["from"]


def test_real_publication_group(db):
    import json
    import os
    from hashlib import sha256
    from pathlib import Path

    import pytest

    from pipelines.publication import publish

    if not os.getenv("TRACKS_FILE"):
        pytest.skip("Set TRACKS_FILE for reviewed Lornie replay")
    from pipelines.graph import REVIEW, publish_graph

    parent = publish(db, Path(os.environ["TRACKS_FILE"]).read_bytes())
    version = publish_graph(db)

    def read():
        return db.execute("select routing_graph()").fetchone()[0]

    envelope = read()
    assert (
        envelope["version"]
        == version
        == sha256(envelope["payload"].encode()).hexdigest()
    )
    graph = json.loads(envelope["payload"])
    assert graph["source"]["version"] == parent
    assert graph["review"] == REVIEW
    assert graph["attributes"]["pcn"] is True
    assert len(graph["nodes"]) == 10
    assert len(graph["edges"]) == 18
    assert all(e["modes"] == ["walking", "cycling"] for e in graph["edges"])
    assert sum(e["metres"] for e in graph["edges"][::2]) == pytest.approx(
        656.10, abs=0.01
    )
    with pytest.raises(ValueError):
        publish_graph(db, dict(REVIEW, closed=list(range(9, 18))))
    assert read() == envelope
    updated = publish_graph(db, dict(REVIEW, closed=[9]), attribute_schema="unknown")
    assert updated != version
    assert "attributes" not in json.loads(read()["payload"])
    assert publish_graph(db) == version
    assert read() == envelope


def test_northeast_publication(db):
    import json
    import os
    from pathlib import Path

    import pytest

    from pipelines.graph import publish_graph
    from pipelines.publication import publish

    if not os.getenv("TRACKS_FILE"):
        pytest.skip("Set TRACKS_FILE for northeast replay")
    publish(db, Path(os.environ["TRACKS_FILE"]).read_bytes())
    publish_graph(db, northeast=True)
    graph = json.loads(db.execute("select routing_graph()").fetchone()[0]["payload"])
    assert set(graph["reviewedTracks"]) == {
        15200,
        4341,
        4338,
        4831,
        273,
        4408,
        4344,
        4396,
    }
    assert len(graph["nodes"]) == 582
    assert len(graph["edges"]) == 1152
    assert sum(e["metres"] for e in graph["edges"]) / 2 == pytest.approx(
        4444.96, abs=0.05
    )
    assert {
        e.get("attributes", graph["attributes"])["pcn"] for e in graph["edges"]
    } == {True, False}
    assert all(e["modes"] == ["walking", "cycling"] for e in graph["edges"])
