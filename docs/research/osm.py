"""Offline shared-path component audit for the archived northeast study."""

import hashlib
import json
from collections import defaultdict
from itertools import pairwise
from math import cos, hypot, radians
from pathlib import Path

from pipelines.national import grade

SOURCE = json.loads((Path(__file__).parent / "fixtures/osm.json").read_text())
YES = {"designated", "yes"}
PATHS = {"cycleway", "footway", "pedestrian", "path"}
MARKED = {"traffic_signals", "pedestrian_signals", "marked", "zebra"}


def allowed(tags):
    return (
        tags.get("access", "yes") in YES
        and tags.get("oneway", "no") == "no"
        and tags.get("foot", "yes") in YES
        and tags.get("bicycle", "yes") in YES
        and not {
            "barrier",
            "construction",
            "proposed",
            "opening_hours",
            "indoor",
            "ford",
            "locked",
        }.intersection(tags)
        and not any("conditional" in key or key.startswith("oneway:") for key in tags)
    )


def components(nodes, tags, ways, restricted, roads, *, quarantine=None):
    blocked = {
        i
        for i, t in tags.items()
        if not allowed(t)
        or (t.get("highway") == "crossing" and t.get("crossing") not in MARKED)
    }
    for n, h in roads:
        if (
            h in ("construction", "motorway", "motorway_link")
            or tags.get(n, {}).get("highway") != "crossing"
        ):
            blocked.add(n)
    points = {}
    links = defaultdict(dict)
    for way, (t, refs) in ways.items():
        level = grade(t)
        if (
            way in restricted
            or not allowed(t)
            or level is None
            or t.get("highway") not in PATHS
            or t.get("foot") not in YES
            or t.get("bicycle") not in YES
            or t.get("surface") == "wood"
            or "boardwalk" in str(t).lower()
        ):
            continue
        connector = t.get("leisure") == "park_connector" or t.get("name", "").endswith(
            "Park Connector"
        )

        def key(i, level=level, refs=refs):
            return str(refs[i]) + (
                "@" + level if level != "0" and 0 < i < len(refs) - 1 else ""
            )

        for j, (a, b) in enumerate(pairwise(refs)):
            if a in blocked or b in blocked or a == b:
                continue
            x, y = nodes[a]
            u, v = nodes[b]
            length = round(
                hypot((x - u) * 111320 * cos(radians((y + v) / 2)), (y - v) * 110574), 3
            )
            if not length:
                continue
            left, right = key(j), key(j + 1)
            points[left], points[right] = nodes[a], nodes[b]
            edge = {"metres": length, "modes": ["walking", "cycling"], "way": way}
            if connector:
                edge["attributes"] = {"pcn": True}
            if right in links[left]:
                if quarantine is None:
                    raise ValueError("Duplicate path needs manual review")
                pair = tuple(sorted((left, right)))
                quarantine.setdefault(pair, {links[left][right]["way"]}).add(way)
                continue
            links[left][right] = links[right][left] = edge
    for a, b in quarantine or {}:
        del links[a][b], links[b][a]
    seen = set()
    for start in links:
        if start in seen or not links[start]:
            continue
        component = [start]
        seen.add(start)
        for a in component:
            for b in links[a]:
                if b not in seen:
                    seen.add(b)
                    component.append(b)
        yield {
            "nodes": {n: points[n] for n in component},
            "edges": [
                dict(edge, **{"from": a, "to": b})
                for a in component
                for b, edge in links[a].items()
            ],
            "attributes": {"schema": "pcn.v1", "pcn": None},
        }


def build(nodes, tags, ways, restricted, roads):
    graphs = components(
        nodes=nodes, tags=tags, ways=ways, restricted=restricted, roads=roads
    )
    largest = max(graphs, key=lambda graph: len(graph["nodes"]), default=None)
    if largest is None:
        raise ValueError("Empty network")
    return largest


def read_inputs(path, bounds):
    import osmium

    west, south, east, north = bounds
    tags = {}
    coords = {}
    ways = {}
    restricted = set()
    roads = []

    class Read(osmium.SimpleHandler):
        def node(self, n):
            if n.tags and west < n.lon < east and south < n.lat < north:
                tags[n.id] = dict(n.tags)

        def way(self, w):
            h = w.tags.get("highway")
            if not h or len(w.nodes) < 2:
                return
            if h not in PATHS:
                if h in ("proposed", "steps", "corridor", "platform"):
                    return
                for j, n in enumerate(w.nodes):
                    if h in ("service", "track") and j in (0, len(w.nodes) - 1):
                        continue
                    if (
                        n.location.valid()
                        and west < n.lon < east
                        and south < n.lat < north
                    ):
                        roads.append((n.ref, h))
                return
            if w.tags.get("foot") not in YES or w.tags.get("bicycle") not in YES:
                return
            if not all(
                n.location.valid() and west < n.lon < east and south < n.lat < north
                for n in w.nodes
            ):
                return
            coords.update((n.ref, [n.lon, n.lat]) for n in w.nodes)
            ways[w.id] = (dict(w.tags), [n.ref for n in w.nodes])

        def relation(self, r):
            if r.tags.get("type", "").startswith("restriction"):
                restricted.update(m.ref for m in r.members if m.type == "w")

    Read().apply_file(str(path), locations=True)
    return {
        "nodes": coords,
        "tags": tags,
        "ways": ways,
        "restricted": restricted,
        "roads": roads,
    }


def verify_digest(path):
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
        if digest != SOURCE["version"]:
            raise ValueError("Unreviewed OSM digest")
        return digest
