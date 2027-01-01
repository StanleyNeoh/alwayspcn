# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "requests==2.34.2", "defusedxml==0.7.1","shapely==2.2.0",
#   "numpy>=2,<3","pyproj==3.8.0",
# ]
# ///
"""Check a local guide export or compare path layers in a Singapore release."""

import argparse
import gzip
import json
import sqlite3
import sys
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipelines.network.layers import GUIDE_GROUPS, guide_lines
from pipelines.network.overlap import compare
from pipelines.network.sources import digest

ROOT = Path(__file__).resolve().parents[1]

PROJECT = Transformer.from_crs(4326, 3414, always_xy=True).transform


def project(geometry):
    return shapely.transform(geometry, PROJECT, interleaved=False)


def rows(root, record, kinds=None):
    name = record["file"]
    if Path(name).name != name or not name.endswith(".sqlite.gz"):
        raise ValueError("Unexpected file reference")
    raw = (root / name).read_bytes()
    if name != digest(raw) + ".sqlite.gz":
        raise ValueError("Damaged layer")
    with closing(sqlite3.connect(":memory:")) as db:
        db.deserialize(gzip.decompress(raw))
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA query_only=ON")
        for ident, kind, geometry in db.execute("SELECT id,kind,geometry FROM paths"):
            if not kinds or kind in kinds:
                yield ident, kind, shapely.from_geojson(geometry)


def layer_coverage(root):
    manifest = json.loads((root / "current.json").read_bytes())
    records = manifest["sources"]
    # Ordinary paths in Everyday. Plans, streets, closures and diversions
    # cannot substitute for a path. Compare OSM connectors as an extra target.
    paths = {
        "",
        "park",
        "loop",
        "existing",
        "RIR",
        "RAIL CORRIDOR",
        "lta",
        "EXISTING",
        "osm-cycle",
        "guide-pcn",
        "guide-park",
        "guide-cycle",
        "guide-rail",
        "guide-island",
        "guide-east",
    }
    groups = defaultdict(list)
    for key in ("tracks", "loop", "connectors", "lta", "cycling", "osm", "guide"):
        if key == "guide" and key not in records:
            continue
        for _, kind, line in rows(root, records[key], paths | {"osm-pcn"}):
            groups[kind].append(line)
    reference = paths.intersection(groups)
    return {
        "release": manifest["version"],
        "referenceGroups": sorted(reference),
        "layers": compare({k: project(v) for k, v in groups.items()}, reference),
    }


def audit(root, source):
    manifest = json.loads((root / "current.json").read_bytes())
    records = manifest["sources"]
    guide = records.get("guide")
    if source is None:
        if not guide:
            raise ValueError("Provide an authorized --guide file for comparison")
        source = root / "raw" / (guide["sha256"] + ".kml")
    if source.stat().st_size > 16 * 1024 * 1024:
        raise ValueError("Guide exceeds size limit")
    raw = source.read_bytes()
    parsed = list(guide_lines(raw))
    indexed = {i: (kind, geom) for i, kind, geom in rows(root, guide)} if guide else {}
    folders = {
        value: key for key, styles in GUIDE_GROUPS.items() for value in styles.values()
    }
    expected, verified = Counter(), Counter()
    comparison = {key: [] for key in ("Park Connector Network", "Cycling Path Network")}
    for line in parsed:
        kind = line.props["source"]
        folder = folders[kind]
        expected[folder] += 1
        pair = indexed.pop(line.id, None)
        if (
            pair
            and pair[0] == kind
            and shapely.equals_exact(
                shapely.set_precision(line.geometry, 1e-7, mode="pointwise"), pair[1], 0
            )
        ):
            verified[folder] += 1
        if folder in comparison:
            comparison[folder].append(project(line.geometry))

    # Deliberately omit plans, closed/diverted references and ordinary streets.
    public = []
    for key, kinds in (
        ("tracks", None),
        ("loop", None),
        ("lta", None),
        ("osm", {"osm-pcn", "osm-cycle"}),
    ):
        public.extend(project(line) for _, _, line in rows(root, records[key], kinds))
    spatial = shapely.STRtree(public)
    proximity = {}
    for category, lines in comparison.items():
        # Repeat the baseline's capped 10 m sampling on the indexed publication.
        samples = np.concatenate(
            [
                shapely.line_interpolate_point(
                    line, np.arange(0, line.length, 10) + min(5, line.length / 2)
                )
                for line in lines
            ]
        )
        nearest = spatial.geometries.take(spatial.nearest(samples))
        near = int(np.sum(shapely.distance(samples, nearest) <= 15))
        proximity[category] = {
            "samples": len(samples),
            "within15m": near,
            "percent": round(near * 100 / len(samples), 2),
        }
    same = bool(guide and guide["sha256"] == digest(raw))
    return {
        "release": manifest["version"],
        "referenceSha256": digest(raw),
        "folders": {
            k: {"reference": n, "matchingIndexedLines": verified[k]}
            for k, n in expected.items()
        },
        "extraIndexedLines": len(indexed),
        "allGuideLinesIndexed": same and expected == verified and not indexed,
        "publicLayerProximity": proximity,
        "method": "10 m samples, 15 m radius. NParks Tracks and Loop, LTA and OSM connector/cycleway lines. Proximity does not establish access or routing.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--directory", type=Path, help="Published Singapore data directory"
    )
    parser.add_argument(
        "--layers",
        action="store_true",
        help="Compare path vertices and line lengths without requiring a guide export",
    )
    parser.add_argument(
        "--guide",
        type=Path,
        help="Authorized KML. Defaults to the current local export.",
    )
    parser.add_argument(
        "--require-indexed",
        action="store_true",
        help="Exit nonzero if any guide line is missing or different",
    )
    args = parser.parse_args()
    if args.layers and (args.guide or args.require_indexed):
        parser.error("--layers cannot be combined with --guide or --require-indexed")
    root = args.directory or ROOT / ".temp/network"
    if args.layers and args.directory is None and not (root / "current.json").exists():
        root = ROOT / "data/singapore"
    try:
        result = layer_coverage(root) if args.layers else audit(root, args.guide)
    except (ValueError, KeyError, OSError, sqlite3.Error) as exc:
        parser.exit(1, f"Could not verify coverage: {exc}\n")
    print(json.dumps(result, indent=2))
    return int(args.require_indexed and not result["allGuideLinesIndexed"])


if __name__ == "__main__":
    sys.exit(main())
