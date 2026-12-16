from itertools import batched

import pytest


def extract(tmp_path, ways, tags=None, relations=""):
    pytest.importorskip("osmium")
    pytest.importorskip("scipy")
    from pipelines.national import extract

    def xml(values):
        return "".join(f'<tag k="{k}" v="{v}"/>' for k, v in values.items())

    data = ['<osm version="0.6">']
    for i in range(1, 20):
        data.append(
            f'<node id="{i}" lon="{103.8 + i / 10000}" lat="1.35">{xml((tags or {}).get(i, {}))}</node>'
        )
    for i, (refs, attrs) in enumerate(ways, 1):
        nodes = "".join(f'<nd ref="{n}"/>' for n in refs)
        data.append(
            f'<way id="{i}">{nodes}{xml({"highway": "residential", **attrs})}</way>'
        )
    path = tmp_path / "fixture.osm"
    path.write_text("".join(data) + relations + "</osm>")
    return extract(path)["compact"]


def test_mode_specific_return_paths_and_lineage(tmp_path):
    graph = extract(
        tmp_path,
        [
            ([1, 2], {"oneway": "yes"}),
            ([3, 2], {"oneway": "-1"}),
            ([3, 1], {"leisure": "park_connector"}),
            ([1, 4], {"oneway": "yes"}),
            ([2, 5], {"highway": "footway", "bicycle": "dismount"}),
            ([1, 6], {"foot": "no"}),
            ([7, 8], {}),
            ([1, 9], {"highway": "footway"}),
            ([1, 2], {"highway": "footway"}),
        ],
        relations='<relation id="1"><member type="way" ref="9" role="from"/><tag k="type" v="restriction"/></relation>',
    )
    assert [link[3:] for link in batched(graph["links"], 5)] == [
        (7, 1),
        (11, 2),
        (31, 3),
        (3, 4),
        (47, 5),
        (12, 6),
        (47, 8),
        (3, 9),
    ]
    assert len(graph["xy"]) == 14
    assert graph["links"][2] == pytest.approx(11.129, abs=0.005)


def test_restrictions_and_grade_separation(tmp_path):
    graph = extract(
        tmp_path,
        [
            ([1, 2, 3], {}),
            ([1, 2, 4], {"bridge": "yes", "layer": "1"}),
            ([1, 5], {"access": "private"}),
            ([1, 6], {"highway": "motorway"}),
            ([1, 7], {"highway": "construction"}),
            ([1, 8], {"access:conditional": "no @ (Mo)"}),
            ([1, 9], {}),
            ([1, 10], {}),
            ([1, 11], {}),
            ([1, 12], {"motorroad": "yes"}),
            ([1, 13], {"construction": "yes"}),
        ],
        {9: {"barrier": "gate"}, 10: {"bicycle": "no"}},
        '<relation id="1"><member type="way" ref="9" role="from"/><tag k="type" v="restriction"/></relation>',
    )
    assert [link[3:] for link in batched(graph["links"], 5)] == [
        (15, 1),
        (15, 1),
        (15, 2),
        (15, 2),
        (3, 8),
        (3, 9),
    ]
    assert len(graph["xy"]) == 14


def test_unknown_source_fails_before_publish(tmp_path):
    from pipelines.national import publish

    source = tmp_path / "input.pbf"
    source.write_bytes(b"unreviewed")
    with pytest.raises(ValueError, match="digest"):
        publish(source, tmp_path / "graphs")
    assert not (tmp_path / "graphs").exists()


def test_turn_exceptions_and_no_riding_bridges(tmp_path):
    graph = extract(
        tmp_path,
        [
            ([1, 2], {}),
            ([1, 3], {}),
            ([1, 4], {"highway": "path", "name": "Wave Bridge", "bicycle": "yes"}),
            ([1, 5], {"highway": "path", "bridge": "yes", "layer": "1"}),
            ([1, 6], {"highway": "footway", "bicycle": "no"}),
            ([1, 7], {"highway": "footway", "foot": "no"}),
        ],
        relations="""
    <relation id="1"><member type="way" ref="1" role="from"/><tag k="type" v="restriction"/><tag k="except" v="bicycle"/></relation>
    <relation id="2"><member type="way" ref="2" role="from"/><tag k="type" v="restriction"/><tag k="restriction:foot" v="no_right_turn"/></relation>""",
    )
    assert [link[3:] for link in batched(graph["links"], 5)] == [
        (15, 1),
        (12, 2),
        (3, 3),
        (3, 4),
        (3, 5),
    ]


def test_vehicle_and_walking_restrictions(tmp_path):
    graph = extract(
        tmp_path,
        [
            ([1, 2, 3], {}),
            ([1, 2], {"vehicle": "no"}),
            ([1, 2], {"vehicle": "no", "bicycle": "yes"}),
            ([1, 2], {"vehicle:forward": "no"}),
            ([1, 2], {"highway": "footway", "vehicle:backward": "no"}),
            ([1, 3], {"highway": "footway"}),
            ([1, 2], {"highway": "footway", "vehicle": "no"}),
        ],
        {3: {"foot": "no"}},
    )
    assert [link[3:] for link in batched(graph["links"], 5)] == [
        (15, 1),
        (12, 1),
        (3, 2),
        (15, 3),
        (11, 4),
        (39, 5),
        (3, 7),
    ]
