"""Validate source updates and atomically publish Singapore releases."""

import fcntl
import gzip
import json
import os
import re
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile

from . import layers, sources, streets

SCHEMA = "singapore.v1"
PROCESSOR = "portable-v1"


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as worker:
        temp = Path(worker.name)
        try:
            worker.write(data)
            worker.flush()
            os.fsync(worker.fileno())
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


@contextmanager
def lock(root):
    root.mkdir(parents=True, exist_ok=True)
    with (root / ".lock").open("a") as file:
        try:
            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise ValueError("Another network refresh is active") from None
        yield


def archive(root, raw, extension):
    packed = gzip.compress(raw, compresslevel=6, mtime=0)
    key = sources.digest(packed)
    filename = f"{key}.{extension}.gz"
    write(root / filename, packed)
    return filename


def valid(root, record):
    files = {record["file"]}
    if "graph" in record:
        files.add(record["graph"]["file"])
    if "places" in record:
        files.add(record["places"])
    for name in files:
        if not re.fullmatch(r"[a-f0-9]{64}\.(sqlite|json)\.gz", name):
            return False
        path = root / name
        if not path.exists() or sources.digest(path.read_bytes()) != name[:64]:
            return False
    return True


def identity(records):
    # Checking an unchanged remote file updates health, never the feature IDs.
    data = {
        k: {field: v for field, v in r.items() if field != "checked"}
        for k, r in records.items()
    }
    return sources.digest(layers.json_text(data).encode())


def validate_sources(records):
    """A release always separates map and place data from the routing graph."""
    route = records.get("routing", {})
    streets = records.get("osm", {})
    if (
        not all(records.get(key, {}).get("file") for key in sources.PUBLIC)
        or not streets.get("places")
        or "graph" in streets
        or "places" in route
        or route.get("graph", {}).get("file") != route.get("file")
        or not re.fullmatch(r"[a-f0-9]{64}", route.get("graph", {}).get("version", ""))
    ):
        raise ValueError("Invalid Singapore source records")


def activate(root, records):
    validate_sources(records)
    version = identity(records)
    manifest = {"schema": SCHEMA, "version": version, "sources": records}
    data = (json.dumps(manifest, sort_keys=True, indent=2) + "\n").encode()
    history = root / "releases" / f"{version}.json"
    if not history.exists():
        write(history, data)
    write(root / "current.json", data)
    return version


def rollback(root, version):
    if not re.fullmatch(r"[a-f0-9]{64}", version):
        raise ValueError("Expected release digest")
    manifest = json.loads((root / "releases" / f"{version}.json").read_bytes())
    records = manifest["sources"]
    validate_sources(records)
    if (
        manifest["schema"] != SCHEMA
        or manifest["version"] != version
        or identity(records) != version
        or not all(valid(root, r) for r in records.values())
    ):
        raise ValueError("Incomplete or damaged rollback target")
    return activate(root, records)


def check_counts(counts, old):
    for kind, count in old.get("counts", {}).items():
        if count >= 100 and counts.get(kind, 0) < count * 0.8:
            raise ValueError("Coverage fell by over 20 percent, review required")


def update_osm(root, key, old, today, force):
    planning = key == "routing"
    origin = sources.OSM["origin"] if planning else sources.MAP_ORIGIN
    processor = streets.ROUTING_PROCESSOR if planning else streets.STREET_PROCESSOR
    # Compare timestamps and counts only within a single provider's coverage.
    if old.get("origin") != origin:
        old = {}
    transfer = sources.osm_checksum(origin)
    same = not force and old.get("transfer") == transfer
    if (
        same
        and old.get("processor") == processor
        and old["expires"] > today
        and valid(root, old)
    ):
        return dict(old, checked=today)
    raw = None
    if same:
        cached = root / "raw" / (old["sha256"] + ".osm.pbf")
        if cached.is_file():
            candidate = cached.read_bytes()
            if sources.digest(candidate) == old["sha256"]:
                raw = candidate
    if raw is None:
        raw = sources.osm_bytes(origin, transfer)
    sha = sources.digest(raw)
    acquired = old["accessed"] if old.get("sha256") == sha else today
    path = root / "raw" / (sha + ".osm.pbf")
    write(path, raw)
    stamp = streets.snapshot(path)
    if stamp < old.get("modified", ""):
        raise ValueError("OSM snapshot went backwards")
    expires = (datetime.fromisoformat(stamp).date() + timedelta(days=30)).isoformat()
    if expires <= today:
        raise ValueError("OSM snapshot expired")
    info = {
        "attribution": "© OpenStreetMap contributors",
        "sourceUrl": sources.OSM["sourceUrl"],
        "licence": sources.OSM["licence"],
        "licenceUrl": sources.OSM["licenceUrl"],
        "origin": origin,
        "transfer": transfer,
        "modified": stamp,
        "warnDays": 14,
        "expireDays": 30,
        "expires": expires,
        "checked": today,
        "accessed": acquired,
        "processor": processor,
        "bytes": len(raw),
        "sha256": sha,
    }
    members = streets.connector_members(path)
    if planning:
        graph, metrics = streets.planning(path, stamp, acquired, sha, members)
        name = archive(root, graph, "json")
        counts = {k: metrics[k] for k in ("nodes", "links")}
        check_counts(counts, old)
        return dict(info, file=name, counts=counts, graph=dict(metrics, file=name))
    places = {}
    index, counts = layers.database(streets.streets(path, members, places))
    check_counts(counts, old)
    if sum(counts.values()) < 60000:
        raise ValueError("Insufficient street coverage")
    postcodes = {row[4] for row in places.values() if row[4]}
    if len(postcodes) < 60000 or len(places) > 200000:
        raise ValueError("Unexpected Singapore address coverage")
    return dict(
        info,
        file=archive(root, index, "sqlite"),
        counts=counts,
        placeCount=len(places),
        postcodeCount=len(postcodes),
        places=archive(
            root, layers.json_text(sorted(places.values())).encode(), "json"
        ),
    )


def update(root, key, old, client, today, guide=None, force=False):
    if key in ("osm", "routing"):
        return update_osm(root, key, old, today, force)
    processor = PROCESSOR
    reusable = old.get("processor") == processor and valid(root, old)
    acquired = today
    info = {}
    if key in sources.GOVERNMENT:
        feed = sources.GOVERNMENT[key]
        modified, size = sources.government_metadata(feed)
        if modified < old.get("modified", ""):
            raise ValueError("Upstream timestamp went backwards")
        if (
            not force
            and reusable
            and old["modified"] == modified
            and old["bytes"] == size
        ):
            return dict(old, checked=today)
        raw = client.government(feed, size)
        info = {
            "attribution": feed.title,
            "sourceUrl": feed.page,
            "modified": modified,
            "licence": "Singapore Open Data Licence 1.0",
            "licenceUrl": sources.SODL,
            "warnDays": 30,
            "expireDays": 90,
        }
        lines = layers.public_lines(key, raw, feed.minimum)
    elif key == "guide":
        if guide.stat().st_size > 16 * 1024 * 1024:
            raise ValueError("Guide file exceeds size limit")
        raw = guide.read_bytes()
        acquired = datetime.fromtimestamp(guide.stat().st_mtime, UTC).date().isoformat()
        if acquired > today:
            raise ValueError("Guide file has a future timestamp")
        same = sources.digest(raw) == old.get("sha256")
        if same:
            acquired = old["accessed"]
        if (
            datetime.fromisoformat(today) - datetime.fromisoformat(acquired)
        ).days >= 30:
            raise ValueError("Guide export has expired")
        if same and reusable:
            return old
        if acquired < old.get("accessed", ""):
            raise ValueError("Guide file is older than active snapshot")
        info = {
            "attribution": "PCN and Cycling Paths Singapore",
            "sourceUrl": sources.GUIDE,
            "licence": "Community reference",
            "licenceUrl": sources.GUIDE,
            "warnDays": 7,
            "expireDays": 30,
        }
        lines = layers.guide_lines(raw, minimum=300)
    else:
        raise ValueError("Unexpected source")
    sha = sources.digest(raw)
    if sha == old.get("sha256"):
        acquired = old["accessed"]
    suffix = "kml" if key == "guide" else "geojson"
    path = root / "raw" / f"{sha}.{suffix}"
    write(path, raw)
    index, counts = layers.database(lines)
    check_counts(counts, old)
    if key == "tracks" and counts.get("", 0) < 2000:
        raise ValueError("Missing connector tracks")
    if key == "guide" and counts.get("guide-cycle", 0) < 1200:
        raise ValueError("Insufficient guide cycling coverage")
    return dict(
        info,
        file=archive(root, index, "sqlite"),
        sha256=sha,
        bytes=len(raw),
        accessed=acquired,
        checked=acquired if key == "guide" else today,
        processor=processor,
        counts=counts,
    )


def refresh(root, *, guide=None, force=False, remove_guide=False):
    current = root / "current.json"
    prior = json.loads(current.read_bytes()) if current.exists() else None
    if prior and (
        prior["schema"] != SCHEMA or prior["version"] != identity(prior["sources"])
    ):
        raise ValueError("Invalid active network manifest")
    records = prior["sources"] if prior else {}
    if prior:
        validate_sources(records)
    now = datetime.now(UTC)
    today = now.date().isoformat()
    client = sources.Downloads()
    report = {"run": now.isoformat(), "errors": {}, "states": {}}
    if remove_guide:
        records.pop("guide", None)
    keys = list(sources.PUBLIC) + (["guide"] if guide else [])
    for key in keys:
        old = records.get(key, {})
        try:
            result = update(root, key, old, client, today, guide, force)
            state = (
                "unchanged"
                if result["file"] == old.get("file")
                and result.get("places") == old.get("places")
                else "published"
            )
            records[key] = result
            report["states"][key] = state
        except Exception as exc:  # noqa: BLE001 - A failed source must not block the others.
            # Never leak request URLs or upstream field contents.
            message = (
                str(exc)
                if type(exc) is ValueError
                and len(str(exc)) < 120
                and "://" not in str(exc)
                else type(exc).__name__
            )
            report["errors"][key] = message
            report["states"][key] = "retained" if old else "missing"
    if "guide" in records and not guide:
        age = (
            now.date() - datetime.fromisoformat(records["guide"]["accessed"]).date()
        ).days
        report["states"]["guide"] = "expired" if age >= 30 else "local"
        if age >= 30:
            report["errors"]["guide"] = (
                "Guide expired. Provide a new export or use --remove-guide."
            )
    # A partial first run must never displace a working bundled release.
    if all(key in records for key in sources.PUBLIC):
        report["version"] = activate(root, records)
    write(root / "refresh-status.json", (layers.json_text(report) + "\n").encode())
    return report
