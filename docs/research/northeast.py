# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0", "shapely==2.2.0", "pyproj==3.8.0"]
# ///
"""Desktop review only. Never copy nearby geometry or access into the graph."""

import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

import osmium
import shapely as sh
from pyproj import Transformer

root = Path(__file__).resolve().parents[2] / "pipelines"
project = Transformer.from_crs(4326, 3414, always_xy=True).transform


def metres(g):
    return sh.transform(g, project, interleaved=False)


region = sh.box(103.87, 1.38, 103.93, 1.425)
groups = defaultdict(list)
tracks = {}
ura = json.loads((root / "ura.json").read_text())
layers = [
    json.loads((root / name).read_text()) for name in ("tracks.json", "loop.json")
] + [ura["connectors"], ura["cycling"]]
for index, (path, layer) in enumerate(zip(sys.argv[1:5], layers, strict=True)):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != layer["sha256"]:
        raise ValueError(path)
    for f in json.loads(raw)["features"]:
        p = f["properties"]
        g = sh.geometry.shape(f["geometry"])
        if not region.intersects(g):
            continue
        if index == 0:
            tracks[p["OBJECTID"]] = metres(g)
            if p["PARK_TYPE"] != "Park Connector":
                continue
            name = "Tracks PC"
        elif index == 1:
            if p["PCN_LOOP"] != "North Eastern Riverine Loop":
                continue
            name = "Loop"
        elif index == 2:
            if p["CLASSIFCTN"] != "PCN":
                continue
            name = "URA PCN"
        else:
            name = p["PRP_STATUS"]
        groups[name].append(metres(g.intersection(region)))

pbf = Path(sys.argv[5])
if (
    hashlib.sha256(pbf.read_bytes()).hexdigest()
    != "f786a63899e8a2edc3159c8bd452e688d490e92c2c7dae4781e2d291437d8cd5"
):
    raise ValueError(pbf)
paths = {}
conflicts = []
for w in osmium.FileProcessor(str(pbf)).with_locations():
    if not w.is_way():
        continue
    t = w.tags
    if not any(k in t for k in ("highway", "railway", "waterway", "tunnel", "bridge")):
        continue
    if len(w.nodes) < 2 or not all(n.location.valid() for n in w.nodes):
        continue
    g = sh.LineString([(n.lon, n.lat) for n in w.nodes])
    if not g.intersects(region):
        continue
    g = metres(g)
    if t.get("leisure") == "park_connector":
        groups["OSM PC"].append(g.intersection(metres(region)))
    if t.get("highway") not in ("footway", "path", "cycleway") or any(
        k in t for k in ("layer", "bridge", "tunnel", "construction")
    ):
        conflicts.append((w.id, g))
    elif (
        t.get("foot") in ("designated", "yes")
        and t.get("bicycle") in ("designated", "yes")
        and t.get("access", "yes") == "yes"
        and t.get("oneway", "no") == "no"
    ):
        paths[w.id] = g
reference = sh.union_all(groups["Tracks PC"])
for name, lines in groups.items():
    merged = sh.union_all(lines)
    print(
        name,
        len(lines),
        round(sum(x.length for x in lines)),
        round(merged.length),
        round(merged.difference(reference.buffer(10)).length),
    )
for k in [4341, 4338, 4831, 273, 4408, 4344, 4396]:
    g = tracks[k]
    nearby = {i: z for i, z in paths.items() if z.distance(g) < 10}
    samples = sh.points(sh.get_coordinates(sh.segmentize(g, 1)))
    print(
        k,
        round(g.length, 2),
        round(sh.distance(samples, sh.union_all(list(nearby.values()))).max(), 2),
        sorted(nearby),
        [i for i, z in conflicts if z.intersects(g)],
    )
print(
    "Shared OSM vertices",
    len(set(paths[164418315].coords) & set(paths[243780645].coords)),
)
