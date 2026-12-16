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
