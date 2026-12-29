# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.4.0","scipy==1.16.3"]
# ///
"""Build a private Singapore planning graph from the reviewed BBBike snapshot."""

import hashlib
import json
from datetime import date, timedelta
from itertools import pairwise
from math import cos, hypot, radians
from pathlib import Path
from tempfile import NamedTemporaryFile

if __package__:
    from . import osm
else:
    import osm

SOURCE = dict(
    osm.SOURCE,
    id="singapore",
    processor="national-v1",
    bounds=[103.59, 1.22, 104.06, 1.475],
)
STREETS = {
    "residential",
    "living_street",
    "unclassified",
    "service",
    "tertiary",
    "secondary",
    "primary",
    "primary_link",
    "secondary_link",
    "tertiary_link",
}
WALK = STREETS | {"footway", "pedestrian", "steps", "path"}
RIDE = STREETS | {"cycleway", "path"}
YES = {"designated", "yes", "permissive", "official"}


def excluded(tags):
    return (
        tags.get("access", "yes") not in YES
        or tags.get("motorroad") == "yes"
        or tags.get("expressway") == "yes"
        or tags.get("area") == "yes"
        or tags.get("highway") in ("construction", "proposed")
        or tags.get("opening_hours", "24/7") != "24/7"
        or any(
            key in tags
            for key in (
                "barrier",
                "construction",
                "proposed",
                "locked",
                "ford",
                "indoor",
                "closed",
                "disused",
            )
        )
        or any("conditional" in k for k in tags)
    )


def directions(tags, pushing=False):
    h = tags.get("highway")
    flags = 0
    for mode, shift, defaults in (("foot", 0, WALK), ("bicycle", 2, RIDE)):
        access = tags.get(mode)
        if shift and access not in YES and tags.get("vehicle", "yes") not in YES:
            continue
        if (
            not (shift and pushing)
            and tags.get(mode, "yes" if h in defaults else "no") not in YES
        ):
            continue
        default = (
            tags.get("oneway", "yes" if tags.get("junction") == "roundabout" else "no")
            if shift and not pushing
            else "no"
        )
        direction = tags.get("oneway:" + mode, default)
        if (
            direction in ("no", "0", "false", "yes", "1", "true")
            and tags.get(
                mode + ":forward",
                tags.get("vehicle:forward", "yes") if shift else "yes",
            )
            in YES
        ):
            flags |= 1 << shift
        if (
            direction in ("no", "0", "false", "-1")
            and tags.get(
                mode + ":backward",
                tags.get("vehicle:backward", "yes") if shift else "yes",
            )
            in YES
        ):
            flags |= 2 << shift
    return flags


def largest(size, segments, bit):
    import numpy as np
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import connected_components

    starts, ends = [], []
    for a, b, _, flags, _ in segments:
        if flags & bit:
            starts.append(a)
            ends.append(b)
        if flags & (2 * bit):
            starts.append(b)
            ends.append(a)
    matrix = csr_matrix((np.ones(len(starts)), (starts, ends)), shape=(size, size))
    _, labels = connected_components(matrix, connection="strong")
    counts = np.bincount(labels)
    if not counts.size or counts.max() < 2:
        raise ValueError("Empty mode network")
    return labels == counts.argmax()


def compact(points, segments):
    walk = largest(len(points), segments, 1)
    ride = largest(len(points), segments, 4)
    indices = {}
    xy = []
    links = []
    for a, b, d, flags, way in segments:
        if not (walk[a] and walk[b]):
            flags &= ~3
        if not (flags & 12 and ride[a] and ride[b]):
            flags &= ~(12 | 32)
        if flags & 15:
            for i in (a, b):
                if i not in indices:
                    indices[i] = len(indices)
                    xy.extend(points[i])
            links.extend((indices[a], indices[b], d, flags, way))
    return {"xy": xy, "links": links}


# In the portable network the upper bits of each link flag carry a tariff
# category. Keep access, direction, PCN and dismount in the original six bits.
PATH_TYPES = ("road_local", "cycling_path", "footpath", "road_secondary", "road_major")


def path_type(tags):
    road = tags["highway"]
    if road in ("primary", "primary_link"):
        return "road_major"
    if road in ("secondary", "tertiary", "secondary_link", "tertiary_link"):
        return "road_secondary"
    if road == "cycleway" or (
        road in ("path", "footway", "pedestrian")
        and tags.get("bicycle") == "designated"
    ):
        return "cycling_path"
    if road in ("footway", "steps", "pedestrian", "path"):
        return "footpath"
    return "road_local"


def extract(path, *, connector_ways=frozenset(), classify=False):
    import osmium

    west, south, east, north = SOURCE["bounds"]
    indices = {}
    points = []
    segments = []

    restricted = {}
    masks = {}

    class Read(osmium.SimpleHandler):
        def node(self, n):
            if n.tags:
                t = dict(n.tags)
                mask = 0 if excluded(t) else directions(dict(t, highway="path"))
                if mask != 15:
                    masks[n.id] = mask

        def relation(self, r):
            if r.tags.get("type", "").startswith("restriction"):
                # No incoming-edge state in routing.v1. Drop each affected
                # way for that mode instead of permitting a prohibited turn.
                t = dict(r.tags)
                exceptions = {v.strip() for v in t.get("except", "").split(";")}
                block = 0
                for mode, bits in (("foot", 3), ("bicycle", 12)):
                    applies = t["type"] == "restriction:" + mode or any(
                        key.split(":")[:2] == ["restriction", mode] for key in t
                    )
                    if mode == "bicycle" and t["type"] == "restriction":
                        applies |= (
                            "restriction" in t
                            or "restriction:conditional" in t
                            or not any(k.startswith("restriction:") for k in t)
                        )
                    if applies and mode not in exceptions:
                        block |= bits
                for m in r.members:
                    if m.type == "w":
                        restricted[m.ref] = restricted.get(m.ref, 0) | block

        def way(self, w):
            h = w.tags.get("highway")
            if h not in WALK and h not in RIDE:
                return
            t = dict(w.tags)
            level = osm.grade(t)
            if (
                excluded(t)
                or level is None
                or "expressway" in t.get("name", "").lower()
            ):
                return
            flags = directions(t)
            if h == "footway" and t.get("bicycle") in (None, "dismount") and flags & 3:
                # Walking a bike follows walking direction. Keep stricter bike
                # direction tags if present, ignoring vehicle-only oneway.
                push = directions(t, pushing=True) & ((flags & 3) << 2)
                if push:
                    flags |= push | 32
            name = " ".join((t.get("name", ""), t.get("bridge:name", ""))).lower()
            if (
                t.get("surface") == "wood"
                or any(
                    x in name
                    for x in (
                        "boardwalk",
                        "kelong bridge",
                        "wave bridge",
                        "adventure bridge",
                    )
                )
                or ("bridge" in t and h not in STREETS and t.get("bicycle") not in YES)
            ):
                flags &= 3
            if not flags:
                return
            if (
                w.id in connector_ways
                or t.get("leisure") == "park_connector"
                or t.get("name", "").endswith("Park Connector")
            ):
                flags |= 16
            category = (PATH_TYPES.index(path_type(t)) << 6) if classify else 0
            refs = []
            for j, n in enumerate(w.nodes):
                if not n.location.valid() or not (
                    west < n.lon < east and south < n.lat < north
                ):
                    refs.append(None)
                    continue
                # Do not cross the Causeway into Johor.
                if n.lat > 1.46 and 103.75 < n.lon < 103.78:
                    refs.append(None)
                    continue
                key = (
                    n.ref
                    if level == "0" or j in (0, len(w.nodes) - 1)
                    else (n.ref, level)
                )
                if key not in indices:
                    indices[key] = len(points)
                    points.append((n.lon, n.lat))
                refs.append((indices[key], masks.get(n.ref, 15)))
            for a, b in pairwise(refs):
                if a is None or b is None or a == b:
                    continue
                (a, left), (b, right) = a, b
                modes = flags & left & right
                if flags & 32:
                    modes &= 3 | ((modes & 3) << 2)
                if not modes:
                    continue
                x, y = points[a]
                u, v = points[b]
                d = round(
                    hypot(
                        (x - u) * 111320 * cos(radians((y + v) / 2)), (y - v) * 110574
                    ),
                    3,
                )
                if d:
                    segments.append((a, b, d, modes | (flags & 48) | category, w.id))

    Read().apply_file(str(path), locations=True)
    for i, (a, b, d, flags, way) in enumerate(segments):
        block = restricted.get(way, 0)
        if flags & 32 and block & 3:
            block |= 12
        if block:
            segments[i] = (a, b, d, flags & ~block, way)
    network = compact(points, segments)
    if classify:
        network["pathTypes"] = list(PATH_TYPES)
    return {
        "nodes": {},
        "edges": [],
        "attributes": {"schema": "pcn.v1", "pcn": None},
        "compact": network,
    }


def publish(path, directory):
    osm.verify_digest(path)
    accessed = date.fromisoformat(SOURCE["accessed"])
    expires = accessed + timedelta(days=SOURCE["expireDays"])
    if not accessed <= date.today() < expires:
        raise ValueError("Review expired")
    graph = extract(path)
    graph.update(
        schema="routing.v1",
        source=SOURCE,
        expires=expires.isoformat(),
        warning="Private planning only. Walk bikes on flagged footways. Access and PCN inferred from OSM. No live closures or field checks.",
    )
    payload = json.dumps(graph, sort_keys=True, separators=(",", ":"), allow_nan=False)
    version = hashlib.sha256(payload.encode()).hexdigest()
    directory.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", dir=directory, delete=False) as output:
        json.dump(
            {"version": version, "payload": payload}, output, separators=(",", ":")
        )
    Path(output.name).replace(directory / (version + ".json"))
    return version


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(publish(args.input, args.output))
