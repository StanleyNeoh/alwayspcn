import gzip
import json
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from defusedxml.common import DefusedXmlException
from shapely import LineString, MultiLineString

from pipelines.bundle import bundle
from pipelines.network import layers, publish, sources, streets
from pipelines.network.overlap import compare

ROOT = Path(__file__).parents[1]
POINTS = [[103.8, 1.23], [103.9, 1.34]]


def test_overlap_counts_distinct_vertices_and_the_union_of_other_groups():
    lines = {
        "path": [
            LineString([(0, 0), (20, 0)]),
            LineString([(20, 0), (80, 0)]),
        ],
        "west": [LineString([(40, 0), (0, 0)])],
        "east": [LineString([(35, 0), (80, 0)])],
    }
    result = json.loads(json.dumps(compare(lines, {"west", "east"})))
    path = result["path"]
    assert path["distinctVertices"] == 3
    assert path["sharedVertices"] == 2
    assert path["within15m"] == {
        "vertices": 3,
        "verticesByGroup": {"west": 2, "east": 2},
        "fullFeatures": 2,
        "outsideMetres": 0,
    }
    # A comparison target must not fill gaps in the reference groups.
    assert result["west"]["within5m"]["outsideMetres"] == 30


def test_nearby_endpoints_do_not_hide_gaps_or_disconnected_parts():
    lines = {
        "loop": [MultiLineString([[(0, 0), (100, 0)], [(0, 40), (100, 40)]])],
        "crossings": [
            LineString([(0, -10), (0, 10)]),
            LineString([(100, -10), (100, 10)]),
            LineString([(0, 50), (100, 50)]),
        ],
    }
    result = compare(lines, set(lines))["loop"]
    assert result["within5m"]["vertices"] == 2
    assert result["within5m"]["outsideMetres"] == 190
    assert result["within15m"]["vertices"] == 4
    assert result["within15m"]["fullFeatures"] == 0
    assert result["within15m"]["outsideMetres"] == 70


def collection(*features):
    return json.dumps(
        {"type": "FeatureCollection", "features": list(features)}
    ).encode()


def line(i=1, points=None, **props):
    return {
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": POINTS if points is None else points,
        },
        "properties": {"OBJECTID": i, **props},
    }


def guide():
    return b"""<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
    <name>PCN and Cycling Paths Singapore</name>
    <Folder><name>Park Connector Network</name><Placemark>
    <name>Test path</name><description>&lt;b&gt;not loaded&lt;/b&gt;</description>
    <styleUrl>#line-0288D1-3503</styleUrl>
    <MultiGeometry><LineString><coordinates>103.8,1.3,0 103.9,1.4,0</coordinates></LineString>
    <LineString><coordinates>103.8,1.3 103.91,1.4</coordinates></LineString></MultiGeometry>
    </Placemark></Folder>
    <Folder><name>Cycling Path Network</name><Placemark>
    <styleUrl>#line-A52714-3519-nodesc</styleUrl>
    <LineString><coordinates>103.9,1.4 103.81,1.32</coordinates></LineString></Placemark></Folder>
    <Folder><name>Closures and Diversions</name><Placemark>
    <styleUrl>#line-4E342E-6199</styleUrl>
    <LineString><coordinates>103.9,1.4 103.81,1.32</coordinates></LineString></Placemark></Folder>
    </Document></kml>"""


def test_guide_preserves_parts_and_ignores_markup():
    rows = list(layers.guide_lines(guide()))
    assert [r.props["source"] for r in rows] == [
        "guide-pcn",
        "guide-pcn",
        "guide-cycle",
        "closed",
    ]
    assert len({r.id for r in rows}) == 4
    assert rows[0].props == {"source": "guide-pcn", "name": "Test path"}
    with pytest.raises(ValueError):
        list(layers.guide_lines(guide().replace(b"0288D1", b"123456")))
    with pytest.raises(ValueError):
        list(layers.guide_lines(guide().replace(b"103.8", b"80.8")))
    with pytest.raises(ValueError, match="folder"):
        list(
            layers.guide_lines(guide().replace(b"Closures and Diversions", b"Sketches"))
        )
    with pytest.raises(DefusedXmlException):
        list(layers.guide_lines(b'<!DOCTYPE kml [<!ENTITY greeting "Hi">]>' + guide()))


def test_review_requires_matching_source_bytes_and_feature_id(tmp_path, monkeypatch):
    raw = collection(
        line(1, PARK="Punggol", PCN_LOOP="North"),
        line(2, PARK="Punggol", PCN_LOOP="North"),
    )
    review = {
        "dataset": "loop",
        "sha256": sources.digest(raw),
        "ids": [1],
        "status": "existing",
    }
    path = tmp_path / "sections.json"
    path.write_text(json.dumps([review]))
    monkeypatch.setattr(layers, "REVIEWS", path)
    verified, other = layers.public_lines("loop", raw, 1)
    assert verified.props["review"] == review
    assert "review" not in other.props
    updated = layers.public_lines("loop", raw.replace(b"North", b"South"), 1)
    assert all("review" not in row.props for row in updated)


def test_ura_conflicts_preserve_both_ids_and_unknown_sources_fail():
    features = collection(
        line(14, PRP_STATUS="PLANNED"),
        line(3, list(reversed(POINTS)), PRP_STATUS="EXISTING"),
    )
    (result,) = layers.public_lines("cycling", features, 2)
    assert result.id == 2**33 + 3
    assert result.props == {"source": "CONFLICT", "sourceIds": [3, 14]}
    with pytest.raises(ValueError):
        list(
            layers.public_lines("cycling", collection(line(PRP_STATUS="UNREVIEWED")), 1)
        )
    with pytest.raises(ValueError):
        list(layers.public_lines("cycling", features, 3))


@pytest.mark.parametrize(
    "points",
    [
        [],
        [[103, 1]],
        [[1.35, 103.8], [1.352, 103.9]],
        [[103.8, 1.3], [103.8, 1.3]],
        [[103.8, 1.3], [103.8, float("nan")]],
        [[103.8, 1.3], ["103.9", 1.3]],
        [[103.8, 1.3], [103.9, 1.3, 0]],
    ],
)
def test_bad_geometry_rejected(points):
    with pytest.raises(ValueError):
        list(
            layers.public_lines(
                "connectors", collection(line(points=points, CLASSIFCTN="PCN")), 1
            )
        )


def test_park_and_connector_permissions_do_not_leak_to_lta():
    path = line(
        PARK_TYPE="Park Connector",
        PARK="A",
        TYPE="Footpath",
        ALLOW_CYCLING="N",
        ALLOW_WALKING=None,
    )
    park = line(
        2,
        PARK_TYPE="Park",
        PARK="B",
        TYPE="Cycle Track",
        ALLOW_CYCLING="Y",
        ALLOW_WALKING="Y",
    )
    a, b = layers.public_lines("tracks", collection(path, park), 2)
    (c,) = layers.public_lines(
        "lta",
        collection(line(OBJECTID_1=1, CYL_PATH="A", AGENCY_MAINT="Town Council")),
        1,
    )
    assert a.props["cycling"] == "N" and a.props["walking"] is None
    assert b.props["source"] == "park" and b.props["cycling"] == "Y"
    assert "cycling" not in c.props
    assert len({a.id, b.id, c.id}) == 3
    with pytest.raises(ValueError):
        list(layers.public_lines("tracks", collection(path, path), 1))
    path["properties"]["ALLOW_WALKING"] = "unverified"
    with pytest.raises(ValueError):
        list(layers.public_lines("tracks", collection(path), 1))


def release_records(name, checked="2026-12-10"):
    records = {key: {"file": name or key, "checked": checked} for key in sources.PUBLIC}
    records["osm"]["places"] = name or "places"
    records["routing"]["graph"] = {"file": name or "routing", "version": "a" * 64}
    return records


def test_incomplete_or_combined_records_never_activate(tmp_path):
    original = release_records("original")
    original["osm"]["graph"] = original.pop("routing")["graph"]
    digest = publish.identity(original)
    data = {"schema": publish.SCHEMA, "sources": original, "version": digest}
    (tmp_path / "current.json").write_text(json.dumps(data))
    publications = tmp_path / "releases"
    publications.mkdir()
    (publications / (digest + ".json")).write_text(json.dumps(data))
    for operation in [
        lambda: publish.activate(tmp_path, original),
        lambda: publish.refresh(tmp_path),
        lambda: publish.rollback(tmp_path, digest),
        lambda: bundle(tmp_path, tmp_path / "dist"),
    ]:
        with pytest.raises(ValueError, match="source records"):
            operation()
        assert json.loads((tmp_path / "current.json").read_text()) == data
    mismatched = release_records("one")
    mismatched["routing"]["graph"]["file"] = "other"
    with pytest.raises(ValueError, match="source records"):
        publish.activate(tmp_path, mismatched)


def test_independent_updates_do_not_mask_failure_or_renew_old_files(
    tmp_path, monkeypatch
):
    day = "2026-12-20"

    def fake(root, key, old, *args):
        if key == "loop":
            raise ValueError("Invalid source")
        return release_records(f"{key}-updated", day)[key]

    monkeypatch.setattr(publish, "update", fake)
    first = publish.refresh(tmp_path)
    assert first["states"]["loop"] == "missing"
    assert not (tmp_path / "current.json").exists()
    initial = release_records(None)
    publish.activate(tmp_path, initial)
    second = publish.refresh(tmp_path)
    assert second["errors"] == {"loop": "Invalid source"}
    active = json.loads((tmp_path / "current.json").read_bytes())["sources"]
    assert active["loop"] == initial["loop"]
    assert active["tracks"]["checked"] == day
    assert second["version"] == publish.refresh(tmp_path)["version"]


def test_release_lock_and_rollback_require_intact_content(tmp_path):
    with (
        publish.lock(tmp_path),
        pytest.raises(ValueError, match="active"),
        publish.lock(tmp_path),
    ):
        pytest.fail("lock admitted two jobs")
    name = publish.archive(tmp_path, b"one", "sqlite")
    one = publish.activate(tmp_path, release_records(name))
    two = publish.activate(
        tmp_path, release_records(publish.archive(tmp_path, b"two", "sqlite"))
    )
    assert publish.rollback(tmp_path, one) == one
    assert publish.rollback(tmp_path, two) == two
    (tmp_path / name).write_bytes(b"damaged")
    with pytest.raises(ValueError, match="damaged"):
        publish.rollback(tmp_path, one)
    with pytest.raises(ValueError):
        publish.rollback(tmp_path, "../current")
    assert json.loads((tmp_path / "current.json").read_bytes())["version"] == two


def test_untrusted_downloads_and_coverage_regressions_fail_closed():
    for url in (
        "http://s3.ap-southeast-1.amazonaws.com/a",
        "https://s3.ap-southeast-1.amazonaws.com.other/a",
        "https://s3.ap-southeast-1.amazonaws.com@invalid.test/key",
    ):
        with pytest.raises(ValueError):
            sources.signed_url({"code": 0, "data": {"url": url}})
    with pytest.raises(ValueError):
        publish.check_counts({"a": 79}, {"counts": {"a": 100}})


def test_relation_membership_is_evidence_only(tmp_path):
    from pipelines.national import extract

    path = tmp_path / "fixture.osm"
    path.write_text("""<osm version="0.6">
    <node id="1" lon="103.8" lat="1.3"/><node id="2" lon="103.81" lat="1.3"/>
    <node id="3" lon="103.82" lat="1.3"/><node id="4" lon="103.83" lat="1.3"/>
    <way id="8"><nd ref="1"/><nd ref="2"/><tag k="highway" v="path"/></way>
    <way id="9"><nd ref="2"/><nd ref="3"/><tag k="highway" v="path"/><tag k="access" v="private"/></way>
    <way id="10"><nd ref="1"/><nd ref="4"/><tag k="highway" v="path"/></way>
    <relation id="45"><member type="way" ref="8" role=""/><member type="way" ref="9" role=""/>
    <member type="way" ref="10" role="proposed"/><tag k="type" v="route"/>
    <tag k="name" v="Test Park Connector"/><tag k="route" v="bicycle"/></relation></osm>""")
    members = streets.connector_members(path)
    assert members == {8, 9}
    links = extract(path, connector_ways=members)["compact"]["links"]
    assert [flag & 63 for flag in links[3::5]] == [31, 15] and links[4::5] == [8, 10]


def test_distributed_snapshot_integrity_and_source_isolation(tmp_path):
    root = ROOT / "data/singapore"
    manifest = json.loads((root / "current.json").read_text())
    records = manifest["sources"]
    assert set(records) == set(sources.PUBLIC)
    assert publish.identity(records) == manifest["version"]
    for key, record in records.items():
        assert publish.valid(root, record)
        if key == "routing":
            assert record["file"] == record["graph"]["file"]
            assert record["origin"] == sources.OSM["origin"]
            assert record["sha256"] != records["osm"]["sha256"]
            assert "places" not in record
            envelope = json.loads(gzip.decompress((root / record["file"]).read_bytes()))
            assert sources.digest(envelope["payload"].encode()) == envelope["version"]
            assert envelope["version"] == record["graph"]["version"]
            graph = json.loads(envelope["payload"])
            assert set(graph) == {"schema", "source", "expires", "warning", "compact"}
            assert record["processor"] == streets.ROUTING_PROCESSOR
            assert graph["source"]["processor"] == record["processor"]
            continue
        if key == "osm":
            assert record["origin"] == sources.MAP_ORIGIN
            assert "graph" not in record
            assert record["processor"] == streets.STREET_PROCESSOR
            places = json.loads(gzip.decompress((root / record["places"]).read_bytes()))
            assert len(places) == record["placeCount"] <= 200_000
            codes = {row[4] for row in places if row[4]}
            assert len(codes) == record["postcodeCount"] >= 60_000
            assert all(len(code) == 6 and code.isdigit() for code in codes)
        with closing(sqlite3.connect(":memory:")) as db:
            db.deserialize(gzip.decompress((root / record["file"]).read_bytes()))
            assert (
                dict(db.execute("select kind,count(*) from paths group by kind"))
                == record["counts"]
            )
            assert db.execute("select count(*) from bounds").fetchone()[0] == sum(
                record["counts"].values()
            )
    exported = tmp_path / "dist"
    assert bundle(root, exported) == manifest["version"]
    assert {p.name for p in root.iterdir()} == {p.name for p in exported.iterdir()}


@pytest.mark.parametrize(
    ("tags", "kind"),
    [
        ({"highway": "primary_link"}, "road_major"),
        ({"highway": "secondary"}, "road_secondary"),
        ({"highway": "tertiary_link"}, "road_secondary"),
        ({"highway": "residential"}, "road_local"),
        ({"highway": "service"}, "road_local"),
        ({"highway": "footway", "bicycle": "dismount"}, "footpath"),
        ({"highway": "path", "bicycle": "designated"}, "cycling_path"),
        ({"highway": "cycleway"}, "cycling_path"),
    ],
)
def test_path_types(tags, kind):
    from pipelines.national import path_type

    assert path_type(tags) == kind


def test_classification_preserves_access_and_never_adds_an_expressway(tmp_path):
    from pipelines.national import extract

    path = tmp_path / "ways.osm"
    path.write_text("""<osm version="0.6">
    <node id="1" lon="103.8" lat="1.3"/><node id="2" lon="103.81" lat="1.3"/>
    <node id="3" lon="103.82" lat="1.3"/><node id="4" lon="103.83" lat="1.3"/>
    <way id="8"><nd ref="1"/><nd ref="2"/><tag k="highway" v="footway"/></way>
    <way id="9"><nd ref="2"/><nd ref="3"/><tag k="highway" v="primary"/></way>
    <way id="10"><nd ref="3"/><nd ref="4"/><tag k="highway" v="cycleway"/></way>
    <way id="11"><nd ref="1"/><nd ref="4"/><tag k="highway" v="motorway"/></way>
    </osm>""")
    current = extract(path)["compact"]
    links = current["links"]
    assert links[4::5] == [8, 9, 10]
    assert [current["pathTypes"][flag >> 6] for flag in links[3::5]] == [
        "footpath",
        "road_major",
        "cycling_path",
    ]
    assert [flag & 63 for flag in links[3::5]] == [47, 15, 12]


def test_unchanged_guide_does_not_extend_expiry(tmp_path):
    data = guide()
    path = tmp_path / "map.kml"
    path.write_bytes(data)
    old = {
        "sha256": sources.digest(data),
        "file": publish.archive(tmp_path, b"old", "sqlite"),
        "processor": publish.PROCESSOR,
        "accessed": "2026-09-01",
    }
    with pytest.raises(ValueError, match="expired"):
        publish.update(tmp_path, "guide", old, None, "2099-01-01", path)


def test_incomplete_first_refresh_never_promotes(tmp_path, monkeypatch):
    def unavailable(*args):
        raise ValueError("Unexpected https://example.org/signed/private")

    monkeypatch.setattr(publish, "update", unavailable)
    result = publish.refresh(tmp_path)
    assert "version" not in result and not (tmp_path / "current.json").exists()
    assert all(v == "missing" for v in result["states"].values())
    assert "signed" not in (tmp_path / "refresh-status.json").read_text()


def test_country_overlay_clips_crossings_and_ignores_foreign_names(tmp_path):
    path = tmp_path / "country.osm"
    xml = """<osm version="0.6">
    <node id="1" lon="103.6" lat="1.2"/><node id="2" lon="104.1" lat="1.2"/>
    <node id="3" lon="104.1" lat="1.45"/><node id="4" lon="103.6" lat="1.45"/>
    <node id="5" lon="103.8" lat="1.3"/><node id="6" lon="103.8" lat="1.47"/>
    <node id="7" lon="103.85" lat="1.47"><tag k="name" v="Elsewhere"/>
    <tag k="railway" v="station"/></node>
    <way id="8"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/></way>
    <way id="9"><nd ref="5"/><nd ref="6"/><tag k="highway" v="primary"/></way>
    <way id="10"><nd ref="6"/><nd ref="7"/><tag k="highway" v="primary"/>
    <tag k="name" v="Foreign road"/></way>
    <relation id="536780"><member type="way" ref="8" role="outer"/>
    <tag k="ISO3166-1" v="SG"/></relation></osm>"""
    path.write_text(xml)
    places = {}
    (line,) = streets.streets(path, set(), places)
    assert line.geometry.bounds == (103.8, 1.3, 103.8, 1.45)
    assert places == {}
    path.write_text(xml.replace('ref="8"', 'ref="88"'))
    with pytest.raises(ValueError, match="Incomplete"):
        streets.singapore_boundary(path)
    path.write_text(xml.replace('v="SG"', 'v="XX"'))
    with pytest.raises(ValueError, match="Missing"):
        streets.singapore_boundary(path)


def test_singapore_address_points_buildings_and_multipolygon_places(tmp_path):
    path = tmp_path / "places.osm"
    path.write_text("""<osm version="0.6">
    <node id="1" lon="103.6" lat="1.2"/><node id="2" lon="104.1" lat="1.2"/>
    <node id="3" lon="104.1" lat="1.45"/><node id="4" lon="103.6" lat="1.45"/>
    <node id="5" lon="103.8" lat="1.3"/><node id="6" lon="103.81" lat="1.3"/>
    <node id="7" lon="103.81" lat="1.31"/><node id="8" lon="103.8" lat="1.31"/>
    <node id="9" lon="103.85" lat="1.47"><tag k="addr:postcode" v="999123"/></node>
    <node id="10" lon="103.818" lat="1.31"><tag k="name" v="Example"/>
      <tag k="railway" v="station"/><tag k="ref" v="NS7;EW9"/></node>
    <node id="11" lon="103.819" lat="1.31"><tag k="addr:postcode" v="12345"/></node>
    <node id="12" lon="103.82" lat="1.31"><tag k="name" v="Coffee"/>
      <tag k="amenity" v="cafe;restaurant"/><tag k="addr:postcode" v="112233"/>
      <tag k="addr:housename" v="Example Plaza"/></node>
    <node id="13" lon="103.83" lat="1.31"><tag k="name" v="Coffee"/>
      <tag k="amenity" v="cafe"/><tag k="addr:postcode" v="112234"/></node>
    <way id="8"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/></way>
    <way id="9"><nd ref="5"/><nd ref="6"/><nd ref="7"/><nd ref="8"/><nd ref="5"/>
      <tag k="building" v="apartments"/><tag k="addr:housenumber" v="12A"/>
      <tag k="addr:street" v="Example Road"/><tag k="addr:postcode" v="012345"/></way>
    <relation id="20"><member type="way" ref="9" role="outer"/>
      <tag k="type" v="multipolygon"/><tag k="name" v="Example Plaza"/>
      <tag k="shop" v="mall"/><tag k="short_name" v="EXP"/></relation>
    <relation id="536780"><member type="way" ref="8" role="outer"/>
    <tag k="ISO3166-1" v="SG"/></relation></osm>""")
    rows = {}
    assert not list(streets.streets(path, set(), rows))
    assert sorted(rows.values()) == [
        ["12A Example Road", "Address", 103.805, 1.305, "012345", "", ""],
        ["Coffee", "Cafe", 103.82, 1.31, "112233", "Example Plaza", ""],
        ["Coffee", "Cafe", 103.83, 1.31, "112234", "", ""],
        ["Example", "Station", 103.818, 1.31, "", "", "NS7;EW9"],
        ["Example Plaza", "Mall", 103.805, 1.305, "", "", "EXP"],
    ]


def test_two_osm_origins_have_separate_validation(monkeypatch):
    def manifest(url, limit):
        if url.endswith("CHECKSUM.txt"):
            return b"a" * 32 + b"  Singapore.osm.pbf\n"
        return b"b" * 32 + b"  singapore.osm.pbf\n"

    monkeypatch.setattr(sources, "download", manifest)
    assert sources.osm_checksum(sources.OSM["origin"]) == "a" * 32
    assert sources.osm_checksum(sources.MAP_ORIGIN) == "b" * 32
    monkeypatch.setattr(
        sources, "download", lambda *args: b"c" * 32 + b"  unrelated.osm.pbf\n"
    )
    with pytest.raises(ValueError, match="manifest"):
        sources.osm_checksum(sources.MAP_ORIGIN)
    with pytest.raises(ValueError, match="transfer check"):
        sources.osm_bytes(sources.MAP_ORIGIN, "b" * 32)


def test_map_and_routing_refresh_independently(tmp_path, monkeypatch):
    public = release_records(None, "2026-12-01")
    publish.activate(tmp_path, public)

    def update(root, key, old, *args):
        if key == "routing":
            raise ValueError("Upstream unavailable")
        return dict(old, file=key + "-new")

    monkeypatch.setattr(publish, "update", update)
    result = publish.refresh(tmp_path)
    assert result["states"]["osm"] == "published"
    assert result["states"]["routing"] == "retained"
    current = json.loads((tmp_path / "current.json").read_bytes())["sources"]
    assert current["routing"] == public["routing"]
    assert current["osm"]["file"] == "osm-new"
