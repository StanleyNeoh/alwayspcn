"""Build independently attributable, viewport-indexed display layers."""

import json
import math
import sqlite3
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

import shapely
from defusedxml import ElementTree
from shapely.geometry import LineString, shape

from .sources import HERE, digest


@dataclass
class Line:
    id: int
    geometry: object
    props: dict


def text(value):
    if value is None:
        return ""
    if not isinstance(value, str) or len(value) > 512:
        raise ValueError("Invalid name or type")
    return value.strip()


def checked(geometry):
    if (
        geometry.geom_type not in ("LineString", "MultiLineString")
        or geometry.is_empty
        or not geometry.is_valid
        or geometry.has_z
    ):
        raise ValueError("Expected nonempty two-dimensional path")
    w, s, e, n = geometry.bounds
    if not (103.5 <= w <= e <= 104.15 and 1.1 <= s <= n <= 1.55):
        raise ValueError("Coordinates outside Singapore")
    return geometry


def coordinates(geometry):
    if geometry["type"] not in ("LineString", "MultiLineString"):
        raise ValueError("Expected linear geometry")
    parts = geometry["coordinates"]
    for part in [parts] if geometry["type"] == "LineString" else parts:
        if len(part) < 2:
            raise ValueError("Empty path part")
        for point in part:
            if len(point) != 2 or not all(
                type(x) in (int, float) and math.isfinite(x) for x in point
            ):
                raise ValueError("Invalid coordinates")
    return checked(shape(geometry))


def public_lines(key, data, minimum):
    doc = json.loads(data)
    if doc["type"] != "FeatureCollection" or len(doc["features"]) < minimum:
        raise ValueError("Unexpected or incomplete feature collection")
    ids = set()
    merged = {}
    version = digest(data)
    reviews = {
        i: r
        for r in json.loads((HERE / "sections.json").read_bytes())
        if r["dataset"] == key and r["sha256"] == version
        for i in r["ids"]
    }
    offset = {
        "tracks": 0,
        "loop": 2**31,
        "connectors": 2**32,
        "cycling": 2**33,
        "lta": 2**33 + 2**31,
    }[key]
    for feature in doc["features"]:
        p = feature["properties"]
        i = p["OBJECTID_1" if key == "lta" else "OBJECTID"]
        if (
            feature["type"] != "Feature"
            or type(i) is not int
            or not 0 < i < 2**31
            or i in ids
        ):
            raise ValueError("Invalid or repeated source ID")
        ids.add(i)
        geom = coordinates(feature["geometry"])
        if key == "tracks":
            if p["PARK_TYPE"] not in ("Park Connector", "Park"):
                raise ValueError("Unknown NParks park type")
            kind = "" if p["PARK_TYPE"] == "Park Connector" else "park"
            walk, ride = p["ALLOW_WALKING"], p["ALLOW_CYCLING"]
            if any(flag not in ("Y", "N", None) for flag in (walk, ride)):
                raise ValueError("Unknown NParks access flag")
            props = dict(
                source=kind,
                name=text(p["PARK"]),
                pathType=text(p["TYPE"]),
                walking=walk,
                cycling=ride,
            )
        elif key == "lta":
            props = dict(
                source="lta", name=text(p["CYL_PATH"]), pathType=text(p["AGENCY_MAINT"])
            )
        elif key == "loop":
            props = dict(
                source="loop", name=text(p["PARK"]), pathType=text(p["PCN_LOOP"])
            )
        else:
            if key == "connectors":
                kind = p["CLASSIFCTN"]
                if kind not in ("PCN", "RIR", "RAIL CORRIDOR"):
                    raise ValueError("Unknown URA connector class")
            else:
                kind = p["PRP_STATUS"]
                if kind not in ("PLANNED", "EXISTING"):
                    raise ValueError("Unknown cycling status")
            # As in the PostGIS reader, normalize whole geometry, never a viewport fragment.
            group = (kind if key == "connectors" else key, geom.normalize().wkb)
            if group in merged:
                previous = merged[group]
                previous.id = min(previous.id, offset + i)
                previous.props["sourceIds"].append(i)
                if previous.props["source"] != kind:
                    previous.props["source"] = "CONFLICT"
                continue
            merged[group] = Line(offset + i, geom, dict(source=kind, sourceIds=[i]))
            continue
        if i in reviews:
            props["review"] = reviews.pop(i)
        yield Line(offset + i, geom, props)
    for line in merged.values():
        line.props["sourceIds"].sort()
        if line.id - offset in reviews:
            line.props["review"] = reviews.pop(line.id - offset)
        yield line
    if reviews:
        raise ValueError("Missing reviewed section")


# Styles are meaningful only inside a known guide folder. Stop on a new convention.
GUIDE_GROUPS = {
    "Park Connector Network": {
        "0288D1": "guide-pcn",
        "7CB342": "guide-park",
        "F9A825": "guide-rail",
        "3949AB": "guide-island",
        "01579B": "guide-east",
    },
    "Cycling Path Network": {"A52714": "guide-cycle"},
    "Closures and Diversions": {"4E342E": "closed", "FFEA00": "diversion"},
    "Mountain Bike Trails": {
        "AFB42B": "mtb-easy",
        "006064": "mtb-medium",
        "000000": "mtb-hard",
        "BDBDBD": "mtb-expert",
    },
    "Future Network": {
        "9C27B0": "future",
        "3949AB": "future",
        "E65100": "pending",
        "795548": "works",
    },
}


def guide_lines(data, minimum=1):
    root = ElementTree.fromstring(data, forbid_dtd=True)
    if root.findtext("./{*}Document/{*}name") != "PCN and Cycling Paths Singapore":
        raise ValueError("Unexpected guide identity")
    counts = Counter()
    i = 0
    for folder in root.findall(".//{*}Folder"):
        name = folder.findtext("{*}name")
        for mark in folder.findall("{*}Placemark"):
            for line in mark.findall(".//{*}LineString"):
                if name == "AlwaysPCN Composed Park Connector Routes":
                    continue  # Custom sketches in the July project, outside the guide.
                style = mark.findtext("{*}styleUrl", "").split("-")
                if (
                    len(style) < 3
                    or style[0] != "#line"
                    or style[1] not in GUIDE_GROUPS.get(name, {})
                ):
                    raise ValueError("Unrecognized guide folder or line style")
                kind = GUIDE_GROUPS[name][style[1]]
                points = []
                for token in line.findtext("{*}coordinates", "").split():
                    fields = token.split(",")
                    if len(fields) not in (2, 3):
                        raise ValueError("Invalid guide position")
                    x, y = map(float, fields[:2])
                    if not math.isfinite(x) or not math.isfinite(y):
                        raise ValueError("Nonfinite guide position")
                    points.append((x, y))
                i += 1
                counts[name] += 1
                # Ignore HTML, remote icons and links. These are reference lines only.
                yield Line(
                    2**35 + i,
                    checked(LineString(points)),
                    dict(source=kind, name=text(mark.findtext("{*}name"))),
                )
    if (
        counts["Park Connector Network"] < minimum
        or counts["Cycling Path Network"] < minimum
    ):
        raise ValueError("Guide is missing required networks")
    total = len(root.findall(".//{*}LineString"))
    extras = sum(
        len(f.findall(".//{*}LineString"))
        for f in root.findall(".//{*}Folder")
        if f.findtext("{*}name") == "AlwaysPCN Composed Park Connector Routes"
    )
    if i + extras != total:
        raise ValueError("Unaccounted guide lines")


def json_text(value):
    return json.dumps(
        value,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
    )


def database(lines):
    """Create one disposable index per source. Preserve original input separately."""
    counts = Counter()
    with TemporaryDirectory() as temp:
        path = Path(temp) / "paths.sqlite"
        db = sqlite3.connect(path)
        try:
            db.executescript("""
                CREATE TABLE paths(id INTEGER PRIMARY KEY, kind TEXT, props TEXT,
                                   geometry TEXT, overview TEXT);
                CREATE VIRTUAL TABLE bounds USING rtree(id, west, east, south, north);
            """)
            for item in lines:
                w, s, e, n = item.geometry.bounds
                kind = item.props.get("review", {}).get("status", item.props["source"])
                counts[kind] += 1
                # Retain sub-metre detail. Small-scale displays need fewer vertices.
                geom = shapely.set_precision(item.geometry, 1e-7, mode="pointwise")
                raw = shapely.to_geojson(geom)
                overview = None
                if (
                    kind not in ("roads", "streets", "service", "park")
                    and shapely.get_num_coordinates(geom) > 3
                ):
                    overview = shapely.to_geojson(
                        geom.simplify(0.000065, preserve_topology=False)
                    )
                db.execute(
                    "INSERT INTO paths VALUES(?,?,?,?,?)",
                    (item.id, kind, json_text(item.props), raw, overview),
                )
                db.execute(
                    "INSERT INTO bounds VALUES(?,?,?,?,?)", (item.id, w, e, s, n)
                )
            if not counts:
                raise ValueError("No lines produced")
            db.commit()
            if db.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise ValueError("Invalid display index")
        finally:
            db.close()
        return path.read_bytes(), dict(counts)
