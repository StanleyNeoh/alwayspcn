# /// script
# requires-python = ">=3.12"
# dependencies = ["networkx==3.7","shapely==2.2.0","pyproj==3.8.0"]
# ///
"""Offline audit. Matching results never flow into the published database."""

import hashlib
import json
import math
import sys
from collections import defaultdict
from itertools import pairwise
from pathlib import Path

import networkx as nx
import shapely as sh
from pyproj import Transformer

project = Transformer.from_crs(4326, 3414, always_xy=True).transform
base = Path(__file__).resolve().parents[2] / "pipelines"
envelope = json.loads(Path(sys.argv[1]).read_text())
if hashlib.sha256(envelope["payload"].encode()).hexdigest() != envelope["version"]:
    raise ValueError("Graph digest")
data = json.loads(envelope["payload"])
manifest = json.loads((Path(__file__).parent / "fixtures/osm.json").read_text())
riverbank = (
    envelope["version"]
    == "6eccad8ee4cebfdf963848b556953a8d2df0d178aa1b4a187a67b723df2ac7e4"
)
if riverbank:
    manifest["processor"] = "shared-ways-riverbank-v1"
if data["source"] != manifest:
    raise ValueError("Unexpected source")
coords = data["nodes"]
graph = nx.DiGraph()
lines = []
pcn = []
ways = []
edge_ids = []
journeys = {}
for e in data["edges"]:
    a, b = e["from"], e["to"]
    marked = e.get("attributes", {}).get("pcn") is True
    d = e["metres"]
    graph.add_edge(a, b, d=d, pcn=d if marked else 0, score=d / 2 if marked else d)
    if a < b:
        lines.append(sh.LineString([project(*coords[a]), project(*coords[b])]))
        pcn.append(marked)
        ways.append(e["way"])
        edge_ids.append((a, b))
print("Graph", envelope["version"])
print(
    "Nodes, directed edges, ways",
    len(coords),
    len(data["edges"]),
    len({e["way"] for e in data["edges"]}),
)
print(
    "Shared metres, OSM connector metres",
    round(graph.size(weight="d") / 2, 2),
    round(graph.size(weight="pcn") / 2, 2),
)
print("Connected", nx.is_strongly_connected(graph))
pairs = [
    ("1913644298", "1754669774"),
    ("1913644298", "8332712262"),
    ("8332712262", "1754669774"),
    ("5286793647", "1754687694@1"),
]
if riverbank:
    pairs.append(("8204278386", "1754669774"))
for a, b in pairs:
    for weight in ("d", "score"):
        route = nx.dijkstra_path(graph, a, b, weight)
        journeys[a, b, weight] = {tuple(sorted(pair)) for pair in pairwise(route)}
        print(
            a,
            b,
            weight,
            *[round(nx.path_weight(graph, route, x), 3) for x in ("d", "pcn", "score")],
        )

groups = defaultdict(list)
ura = json.loads((base / "ura.json").read_text())
for index, (path, layer) in enumerate(
    zip(
        sys.argv[2:],
        [
            json.loads((base / "tracks.json").read_text()),
            ura["connectors"],
            ura["cycling"],
        ],
        strict=True,
    )
):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != layer["sha256"]:
        raise ValueError(path)
    for f in json.loads(raw)["features"]:
        p = f["properties"]
        if index == 0:
            if p["PARK_TYPE"] != "Park Connector":
                continue
            name = "Tracks"
        elif index == 1:
            if p["CLASSIFCTN"] != "PCN":
                continue
            name = "URA PCN"
        else:
            name = p["PRP_STATUS"]
        g = sh.geometry.shape(f["geometry"])
        if not g.intersects(sh.box(*data["source"]["bounds"])):
            continue
        groups[name].append((p, sh.transform(g, project, interleaved=False)))

# Compare samples along each eligible graph edge. Count distinct record IDs,
# including parallel and crossing candidates. Never identify status by distance.
samples = []
for line, marked, way, edge in zip(lines, pcn, ways, edge_ids, strict=True):
    points = list(sh.segmentize(line, 5).coords)
    for a, b in pairwise(points):
        segment = sh.LineString([a, b])
        samples.append((segment.centroid, segment.length, marked, way, edge))
for name, records in groups.items():
    tree = sh.STRtree([g for _, g in records])
    totals = [0.0] * 5
    flagged = set()
    uncertain = defaultdict(float)
    for mid, length, marked, way, edge in samples:
        matches = tree.query(mid, predicate="dwithin", distance=5)
        totals[min(2, len(matches))] += length
        if len(matches):
            if marked:
                totals[3] += length
            if name == "Tracks" and any(
                records[i][0]["ALLOW_CYCLING"] != "Y" for i in matches
            ):
                totals[4] += length
                uncertain[edge] += length
                for i in matches:
                    record = records[i][0]
                    if record["ALLOW_CYCLING"] != "Y":
                        flagged.add(
                            (
                                way,
                                record["OBJECTID"],
                                record["PARK"],
                                str(record["ALLOW_CYCLING"]),
                            )
                        )
    if name == "Tracks":
        sampled = {(way, oid) for way, oid, _, flag in flagged if flag == "N"}
    if flagged:
        for journey, edges in journeys.items():
            print(
                "Near cycling flags (m)",
                *journey,
                round(sum(uncertain[x] for x in edges), 1),
            )
    for entry in sorted(flagged):
        print("Review way, Tracks ID, park, cycling", *entry)
    print(
        name,
        "unmatched / single / multiple / marked nearby / Tracks cycling uncertainty",
        *[round(x, 1) for x in totals],
    )

# Revisit the original midpoint screen using whole line segments.
no_cycling = {
    p["OBJECTID"]: (p["TYPE"], geometry)
    for p, geometry in groups["Tracks"]
    if p["ALLOW_CYCLING"] == "N"
}
print("Reviewed", len(sampled), "sampled pairs")
print(
    "Exact 5 m review: way, ID, sampled, gap m, angle deg, crosses, shared m, nearby m, type"
)
tree = sh.STRtree(lines)
nearby = defaultdict(list)


def bearing(segment):
    (x, y), (u, v) = segment.coords
    return math.degrees(math.atan2(v - y, u - x))


for oid, (kind, geometry) in sorted(no_cycling.items()):
    candidates = defaultdict(list)
    for i in tree.query(geometry, predicate="dwithin", distance=5):
        candidates[ways[i]].append(lines[i])
        nearby[edge_ids[i]].append((oid, geometry))
    if not candidates:
        continue
    parts = [
        sh.LineString([a, b])
        for part in sh.get_parts(geometry)
        for a, b in pairwise(part.coords)
        if a != b
    ]
    for way, segments in sorted(candidates.items()):
        gap, angle = min(
            (line.distance(part), abs((bearing(line) - bearing(part) + 90) % 180 - 90))
            for line in segments
            for part in parts
        )
        path = sh.line_merge(sh.MultiLineString(segments))
        print(
            way,
            oid,
            (way, oid) in sampled,
            round(gap, 2),
            round(angle, 1),
            path.crosses(geometry),
            round(path.intersection(geometry).length, 2),
            round(path.intersection(geometry.buffer(5, quad_segs=64)).length, 2),
            kind,
        )

# Combine buffers before measuring each edge to avoid double counting.
for distance in (1, 2, 5):
    coverage = defaultdict(float)
    for line, edge in zip(lines, edge_ids, strict=True):
        if edge in nearby:
            zone = sh.union_all(
                [g.buffer(distance, quad_segs=64) for _, g in nearby[edge]]
            )
            coverage[edge] = line.intersection(zone).length
    print("Buffered", distance, "m, graph", round(sum(coverage.values()), 2))
    for journey, edges in journeys.items():
        ids = sorted({oid for edge in edges for oid, _ in nearby.get(edge, [])})
        print(
            *journey, round(sum(coverage[e] for e in edges), 2), "IDs within 5 m", ids
        )
