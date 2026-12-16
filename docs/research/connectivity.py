"""Replay a research sample on BBBike PBF and NParks Tracks GeoJSON."""
import json
import sys
from collections import Counter
from pathlib import Path

import osmium
import shapely as s
from pyproj import Transformer

project = Transformer.from_crs(4326, 3414, always_xy=True).transform
ways = {}
crossings = set()
for obj in osmium.FileProcessor(sys.argv[1]).with_locations():
    if obj.is_node() and obj.tags.get("highway") == "crossing":
        crossings.add(obj.id)
    if obj.is_way() and obj.tags.get("highway") in (
        "path", "footway", "cycleway", "pedestrian", "steps"
    ):
        xy = project(*zip(*[(n.lon, n.lat) for n in obj.nodes]))
        ways[obj.id] = s.LineString(zip(*xy)), [n.ref for n in obj.nodes], dict(obj.tags)

tree = s.STRtree([g for g, _, _ in ways.values()])
ids = list(ways)
stats = Counter()
unique = set()
with open(sys.argv[2]) as source:
    for feature in json.load(source)["features"]:
        p = feature["properties"]
        if p["PARK_TYPE"] != "Park Connector":
            continue
        for i, part in enumerate(s.get_parts(s.geometry.shape(feature["geometry"]))):
            line = s.transform(part, project, interleaved=False)
            for radius in (3, 5, 10):
                nearby = tree.query(line, predicate="dwithin", distance=radius)
                matches = [ids[j] for j in nearby if tree.geometries[j].buffer(radius).covers(line)]
                stats[radius, min(len(matches), 2)] += 1
                if radius == 5 and len(matches) == 1:
                    w = matches[0]
                    unique.add((p["OBJECTID"], p["INC_CRC"], i, w))
                    if p["ALLOW_CYCLING"] == "Y" and ways[w][2]["highway"] == "steps":
                        print("conflict", p["OBJECTID"], i, w, round(line.length, 3))
for radius in (3, 5, 10):
    print(radius, stats[radius, 1], stats[radius, 0], stats[radius, 2])


for c in json.loads(Path(__file__).with_name("corrections.json").read_text()):
    key = (c["object"], c["crc"], c["part"], c["way"])
    if (c["action"] == "suppress" and key in unique
            and ways[c["way"]][1] == c["nodes"]
            and ways[c["way"]][2]["highway"] == c["highway"]):
        before = len(unique)
        unique.remove(key)
        print(c["id"], "suppressed", before, len(unique))
    else:
        print(c["id"], "review required")

uses = Counter(node for _, nodes, _ in ways.values() for node in set(nodes))
for a, b in [
    (41425649, 160608025),
    (41524377, 896406907),
    (43444614, 1534268077),
    (46821374, 180910354),
    (41843054, 896403303),
    (161136214, 546406719),
]:
    g, n, t = ways[a]
    h, m, u = ways[b]
    shared = set(n).intersection(m)
    print(a, b, sorted(shared), sorted(shared & crossings),
          round(g.distance(h), 3), all(uses[x] == 1 for x in m))
    for tags in (t, u):
        print({k: tags[k] for k in ("name", "highway", "bridge", "tunnel", "layer",
                                    "covered", "bicycle", "foot") if k in tags})
