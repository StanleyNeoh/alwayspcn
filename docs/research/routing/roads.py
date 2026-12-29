# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "requests==2.34.2", "defusedxml==0.7.1", "shapely==2.2.0",
#   "numpy>=2,<3", "pyproj==3.8.0", "osmium==4.4.0",
# ]
# ///
"""Measure proximity to original AlwaysPCN road lines inside Singapore only."""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import shapely

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from pipelines.check_coverage import project, rows
from pipelines.network.sources import digest
from pipelines.network.streets import singapore_boundary

ROOT = Path(__file__).resolve().parents[3]


def compare(directory, reference):
    osm = json.loads((directory / "current.json").read_bytes())["sources"]["osm"]
    raw = directory / "raw" / (osm["sha256"] + ".osm.pbf")
    if digest(raw.read_bytes()) != osm["sha256"]:
        raise ValueError("Incorrect boundary extract")
    boundary = project(singapore_boundary(raw))
    shapely.prepare(boundary)
    indexed = project(
        [
            geometry
            for _, _, geometry in rows(directory, osm, {"roads", "streets", "service"})
        ]
    )
    tree = shapely.STRtree(indexed)
    original = json.loads(reference.read_bytes())["features"]
    lines = project(
        [shapely.LineString(item["geometry"]["coordinates"]) for item in original]
    )
    lengths = shapely.length(lines)
    # One midpoint per 10 m step, capped to each original segment's end.
    counts = np.maximum(1, np.ceil(lengths / 10).astype(int))
    index = np.repeat(np.arange(len(lines)), counts)
    offsets = np.arange(len(index)) - np.repeat(np.cumsum(counts) - counts, counts)
    distances = offsets * 10 + np.minimum(5, lengths[index] / 2)
    local = matched = 0
    for start in range(0, len(index), 50000):
        batch = slice(start, start + 50000)
        points = shapely.line_interpolate_point(lines[index[batch]], distances[batch])
        points = points[shapely.contains(boundary, points)]
        local += len(points)
        nearest = indexed[tree.nearest(points)]
        matched += int(np.sum(shapely.distance(points, nearest) <= 15))
    return dict(
        referenceLines=len(lines),
        indexLines=len(indexed),
        samples=len(index),
        insideSingapore=local,
        within15m=matched,
        percent=round(100 * matched / local, 2),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path, help="Original AlwaysPCN roads.json")
    parser.add_argument("--directory", type=Path, default=ROOT / ".temp/network")
    args = parser.parse_args()
    print(json.dumps(compare(args.directory, args.reference), indent=2))
