"""Independent OSM-only display and routing products."""

from datetime import UTC, datetime, timedelta
from itertools import batched

import osmium
import shapely
from shapely.geometry import LineString

from .. import national
from .layers import Line, checked, json_text, text
from .sources import OSM, digest

ROUTING_PROCESSOR = "national-path-types-v3"
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
MAJOR |= {road + "_link" for road in MAJOR}
LOCAL = {"residential", "unclassified", "living_street", "pedestrian"}
START = 2**34


def snapshot(path):
    with osmium.io.Reader(str(path)) as reader:
        when = reader.header().get("osmosis_replication_timestamp")
    stamp = datetime.fromisoformat(when)
    today = datetime.now(UTC)
    if stamp > today or stamp <= today - timedelta(days=30):
        raise ValueError("OSM snapshot outside the 30-day planning window")
    return when


def connector_members(path):
    # Relation membership is PCN evidence only. It never adds access or joins.
    result = set()
    for r in osmium.FileProcessor(str(path), osmium.osm.RELATION):
        name = r.tags.get("name", "")
        if (
            r.tags.get("type") == "route"
            and r.tags.get("route") == "bicycle"
            and (name == "Park Connector Network" or name.endswith(" Park Connector"))
            and not r.tags.get("state")
            and not r.tags.get("proposed")
        ):
            result.update(
                m.ref
                for m in r.members
                if m.type == "w" and m.role in ("", "forward", "backward")
            )
    return result


def singapore_boundary(path):
    """Read the country boundary from this display extract and reject partial rings."""
    outer = set()
    for relation in osmium.FileProcessor(str(path), osmium.osm.RELATION):
        if relation.id == 536780 and relation.tags.get("ISO3166-1") == "SG":
            if any(m.role == "inner" for m in relation.members):
                raise ValueError("Review changed Singapore boundary holes")
            outer = {
                m.ref for m in relation.members if m.type == "w" and m.role == "outer"
            }
            break
    if not outer:
        raise ValueError("Missing Singapore boundary")
    parts = []
    ways = (
        osmium.FileProcessor(str(path), osmium.osm.NODE | osmium.osm.WAY)
        .with_locations()
        .with_filter(osmium.filter.IdFilter(outer))
    )
    for way in ways:
        if way.is_way():
            parts.append(LineString([(node.lon, node.lat) for node in way.nodes]))
    polygons, cuts, dangles, invalid = shapely.polygonize_full(parts)
    if len(parts) != len(outer) or not all(
        g.is_empty for g in (cuts, dangles, invalid)
    ):
        raise ValueError("Incomplete Singapore boundary")
    shape = shapely.union_all(list(polygons.geoms))
    if (
        not shape.is_valid
        or not 0.08 < shape.area < 0.19
        or not shapely.contains_xy(shape, 103.85, 1.3)
    ):
        raise ValueError("Unexpected Singapore boundary")
    shapely.prepare(shape)
    return shape


def streets(path, members, places):
    """Road and cycleway context. Include major roads even when riding is disallowed."""
    boundary = singapore_boundary(path)

    def inside(lon, lat):
        return (
            103.5 < lon < 104.15
            and 1.1 < lat < 1.55
            and shapely.contains_xy(boundary, lon, lat)
        )

    def remember(tags, kind, point):
        name = tags.get("name:en", tags.get("name", ""))
        if name and len(name) <= 120 and inside(*point):
            key = (name, kind)
            if key not in places:
                places[key] = [name, kind, *point]

    objects = osmium.FileProcessor(
        str(path), osmium.osm.NODE | osmium.osm.WAY
    ).with_locations()
    for obj in objects:
        if not obj.tags:
            continue
        tags = obj.tags
        if obj.is_node():
            if tags.get("railway") in ("station", "halt") and obj.location.valid():
                remember(tags, "Station", (obj.lon, obj.lat))
            elif (
                tags.get("place") in ("suburb", "town", "neighbourhood")
                and obj.location.valid()
            ):
                remember(tags, "District", (obj.lon, obj.lat))
            continue
        road = tags.get("highway")
        connector = (
            obj.id in members
            or tags.get("leisure") == "park_connector"
            or tags.get("name", "").endswith("Park Connector")
        )
        service = (
            road == "service"
            and tags.get("service")
            not in ("driveway", "parking_aisle", "drive-through")
            and tags.get("access") not in ("private", "no")
        )
        park = tags.get("leisure") in ("park", "nature_reserve", "garden")
        if not (
            park
            or service
            or road in MAJOR
            or road in LOCAL
            or road == "cycleway"
            or connector
        ):
            continue
        points = [(node.lon, node.lat) for node in obj.nodes if node.location.valid()]
        if (
            len(points) < 2
            or len(points) != len(obj.nodes)
            or not any(inside(*p) for p in points)
        ):
            continue
        if park:
            remember(tags, "Park", points[0])
            continue
        if road in ("proposed", "construction") or tags.get("construction"):
            continue
        kind = (
            "osm-pcn"
            if connector
            else "osm-cycle"
            if road == "cycleway"
            else "service"
            if service
            else ("roads" if road in MAJOR else "streets")
        )
        if (
            service
            or road in LOCAL
            or road in ("primary", "secondary", "tertiary")
            or connector
        ):
            remember(
                tags,
                "Park connector" if connector else "Road",
                points[len(points) // 2],
            )
        line = LineString(points)
        if not boundary.covers(line):
            line = line.intersection(boundary)
        if line.length and line.geom_type in ("LineString", "MultiLineString"):
            yield Line(
                START + obj.id,
                checked(line),
                {
                    "source": kind,
                    "name": text(tags.get("name")),
                    "pathType": text(road),
                },
            )


def planning(path, stamp, accessed, checksum, members):
    graph = national.extract(path, connector_ways=members)
    compact = graph["compact"]
    nodes, links = len(compact["xy"]) // 2, len(compact["links"]) // 5
    if not 450_000 <= nodes <= 1_500_000 or not 500_000 <= links <= 2_000_000:
        raise ValueError("Unexpected national network size")
    kind_lengths = {key: 0 for key in (*national.PATH_TYPES, "pcn")}
    lengths = {name: 0 for name in ("walking", "cycling", "connector")}
    for a, b, d, flags, _ in batched(compact["links"], 5):
        if not (0 <= a < nodes and 0 <= b < nodes and 0 < d < 10000 and flags & 15):
            raise ValueError("Invalid national link")
        if flags >> 6 >= len(national.PATH_TYPES):
            raise ValueError("Unknown path type")
        kind_lengths["pcn" if flags & 16 else national.PATH_TYPES[flags >> 6]] += d
        for name, mask in zip(lengths, (3, 12, 16)):
            if flags & mask:
                lengths[name] += d
    if (
        min(kind_lengths.values()) <= 0
        or lengths["walking"] < 9_000_000
        or lengths["cycling"] < 5_000_000
        or lengths["connector"] < 200_000
    ):
        raise ValueError("Insufficient Singapore routing coverage")
    source = dict(
        OSM,
        id="singapore",
        bounds=national.BOUNDS,
        processor=ROUTING_PROCESSOR,
        snapshot=stamp,
        accessed=accessed,
        version=checksum,
    )
    expires = (
        datetime.fromisoformat(stamp).date() + timedelta(days=source["expireDays"])
    ).isoformat()
    graph.update(
        schema="routing.v1",
        source=source,
        expires=expires,
        warning="Planning only. PCN and access inferred from OSM. Check signs and closures before travelling.",
    )
    payload = json_text(graph)
    version = digest(payload.encode())
    raw = json_text({"version": version, "payload": payload}).encode()
    return raw, {
        "version": version,
        "expires": expires,
        "nodes": nodes,
        "links": links,
        "pathKm": {
            key: round(metres / 1000, 2) for key, metres in kind_lengths.items()
        },
        "km": {k: round(d / 1000, 2) for k, d in lengths.items()},
    }
