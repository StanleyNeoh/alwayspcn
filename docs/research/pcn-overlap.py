# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "shapely==2.2.0"]
# ///
"""Compare reviewed inputs without modifying publication or inferring access."""

import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from pyproj import Transformer

root = Path(__file__).resolve().parents[2] / "pipelines"
ura = json.loads((root / "ura.json").read_text())
hashes = [
    json.loads((root / name).read_text())["sha256"]
    for name in ("tracks.json", "loop.json")
]
hashes += [ura[k]["sha256"] for k in ("connectors", "cycling")]
hashes.append("80288a2b1e08b9af00b3f03cf5af41cca18b1e46dfbc7f106468266d177cc199")
project = Transformer.from_crs(4326, 3414, always_xy=True).transform
groups = defaultdict(list)
permissions = defaultdict(set)
statuses = defaultdict(list)
for name, path, digest in zip(
    ("Tracks", "Loop", "URA", "Cycle", "LTA"), sys.argv[1:], hashes, strict=True
):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Unexpected snapshot {path}")
    for f in json.loads(raw)["features"]:
        p = f["properties"]
        if name == "Tracks" and p["PARK_TYPE"] != "Park Connector":
            continue
        category = p.get("CLASSIFCTN", p.get("PRP_STATUS", name))
        geometry = sh.geometry.shape(f["geometry"])
        groups[category].append(geometry)
        if name == "Tracks":
            for part in sh.get_parts(geometry):
                permissions[part.normalize()].add(p["ALLOW_CYCLING"])
        elif name == "Cycle":
            statuses[geometry.normalize()].append((p["OBJECTID"], category))

print(
    "Tracks part keys with differing cycling values",
    sum(len(v) > 1 for v in permissions.values()),
)
for geometry, records in statuses.items():
    if len({status for _, status in records}) > 1:
        print(
            "Conflicting metres",
            round(sh.transform(geometry, project, interleaved=False).length, 2),
            sorted(records),
        )

lines = {}
keys = {}
print(
    "group | features | repeat features | parts | repeat parts | raw km | dissolved km"
)
for name, features in sorted(groups.items()):
    parts = sh.get_parts(features)
    keys[name] = set(sh.to_wkb(sh.normalize(parts)))
    repeated = len(features) - len(set(sh.to_wkb(sh.normalize(features))))
    lines[name] = sh.transform(parts, project, interleaved=False)
    raw = sh.length(lines[name]).sum()
    dissolved = sh.length(sh.union_all(lines[name]))
    print(
        name,
        len(features),
        repeated,
        len(parts),
        len(parts) - len(keys[name]),
        f"{raw / 1000:.3f}",
        f"{dissolved / 1000:.3f}",
        sep=" | ",
    )
print("shared exact parts between groups")
for a in keys:
    for b in keys:
        if a < b and (matches := keys[a] & keys[b]):
            print(a, b, len(matches))
print(
    "sampled group | reference | within 5/10/20 m (km) | >=90% covered parts at 10 m | mixed parts"
)
trees = {name: sh.STRtree(g) for name, g in lines.items()}
for name, targets in {
    "PCN": ["Tracks", "Loop", "EXISTING", "PLANNED", "LTA", "RIR", "RAIL CORRIDOR"],
    "Loop": ["Tracks", "PCN"],
    "Tracks": ["Loop", "PCN"],
    "PLANNED": ["EXISTING", "LTA", "Tracks"],
    "EXISTING": ["PLANNED", "LTA"],
}.items():
    length = sh.length(lines[name])
    count = np.maximum(1, np.ceil(length / 5).astype(int))
    index = np.repeat(np.arange(len(length)), count)
    start = count.cumsum() - count
    weights = (length / count)[index]
    points = sh.line_interpolate_point(
        lines[name][index], (np.arange(len(index)) - start[index] + 0.5) * weights
    )
    distances = {}
    for other in targets:
        # Query only nearby candidates. Farther points remain infinite.
        i, j = trees[other].query(points, predicate="dwithin", distance=20)
        d = np.full(len(points), np.inf)
        np.minimum.at(d, i, sh.distance(points[i], lines[other][j]))
        distances[other] = d
    if name == "PCN":
        distances["NParks"] = np.minimum(distances["Tracks"], distances["Loop"])
        distances["both cycling statuses"] = np.maximum(
            distances["EXISTING"], distances["PLANNED"]
        )
        distances["either cycling status"] = np.minimum(
            distances["EXISTING"], distances["PLANNED"]
        )
    for other, d in distances.items():
        km = [weights[d <= r].sum() / 1000 for r in [5, 10, 20]]
        fraction = np.bincount(index, weights=d <= 10) / count
        print(
            name,
            other,
            " / ".join(f"{x:.3f}" for x in km),
            sum(fraction >= 0.9),
            sum((fraction > 0) & (fraction < 0.9)),
            sep=" | ",
        )
