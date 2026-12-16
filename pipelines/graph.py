import json
from datetime import date, timedelta
from hashlib import sha256

from pipelines.publication import HERE, TRACKS, record_check, validate

REVIEW = json.loads((HERE / "lornie.json").read_text())


def register_node(nodes, review, points, index):
    track = review["track"]
    junction = review.get("junctions", {}).get(str(index))
    key = f"{track}:{index}" if junction is None else f"j:{review['grade']}:{junction}"
    if nodes.setdefault(key, points[index]) != points[index]:
        raise ValueError("Disconnected junction")
    return key


def compile_graph(db, lines, reviews):
    nodes = {}
    edges = []
    for review in reviews:
        track = review["track"]
        line = lines[track]
        modes = [mode for mode in ("walking", "cycling") if line[mode] == "Y"]
        if not modes:
            continue
        points = line["points"]
        direction = review["direction"]
        if direction not in ("both", "forward", "reverse"):
            raise ValueError("Unreviewed direction")

        first, last = review.get("vertices", (0, len(points) - 1))
        closed = review.get("closed", [])
        if not 0 <= first < last < len(points) or any(
            type(i) is not int or not first <= i < last for i in closed
        ):
            raise ValueError("Invalid reviewed extent or closure")
        for i in range(first, last):
            if i in closed:
                continue
            a, b = (
                register_node(nodes, review, points, i),
                register_node(nodes, review, points, i + 1),
            )
            segment = {"type": "LineString", "coordinates": points[i : i + 2]}
            (metres,) = db.execute(
                "select ST_Length(ST_Transform(ST_GeomFromGeoJSON(%s::text),3414))",
                (json.dumps(segment),),
            ).fetchone()
            if metres <= 0:
                raise ValueError("Empty edge")
            attributes = (
                {"attributes": {"pcn": line["pcn"]}} if line.get("pcn") is False else {}
            )
            if direction != "reverse":
                edges.append(
                    {"from": a, "to": b, "metres": metres, "modes": modes, **attributes}
                )
            if direction != "forward":
                edges.append(
                    {"from": b, "to": a, "metres": metres, "modes": modes, **attributes}
                )
    return {"nodes": nodes, "edges": edges}


def reviewed_line(feature, order):
    geometry = feature["geometry"]
    props = feature["properties"]
    parts = geometry["coordinates"]
    if geometry["type"] == "LineString":
        parts = [parts]
    if sorted(order) != list(range(len(parts))) or props["PARK_TYPE"] not in (
        "Park",
        "Park Connector",
    ):
        raise ValueError("Incompatible source")
    points = []
    for index in order:
        part = parts[index]
        if points and points[-1] != part[0]:
            raise ValueError("Unconnected source parts")
        points.extend(part[1:] if points else part)
    return {
        "points": points,
        "walking": props["ALLOW_WALKING"],
        "cycling": props["ALLOW_CYCLING"],
        "pcn": props["PARK_TYPE"] == "Park Connector",
    }


def publish_graph(db, review=REVIEW, *, attribute_schema="pcn.v1", northeast=False):
    """Publish only the reviewed Tracks extent. Closures may narrow eligibility."""
    if dict(review, closed=[]) != dict(REVIEW, closed=[]) or (
        review["track"],
        review["vertices"],
        review["direction"],
    ) != (15200, [9, 18], "both"):
        raise ValueError("Outside Lornie review")
    with db.transaction():
        row = db.execute(
            "select metadata, source, current_date from pcn_versions "
            "join pcn_active using(version) for update of pcn_active"
        ).fetchone()
        if not row:
            raise ValueError("Publish Tracks first")
        metadata, raw, today = row
        if review["sha256"] != TRACKS["sha256"] or any(
            metadata.get(key) != value for key, value in TRACKS.items()
        ):
            raise ValueError("Unreviewed Tracks version")
        expires = date.fromisoformat(TRACKS["accessed"]) + timedelta(
            days=TRACKS["warnDays"]
        )
        if today >= expires:
            raise ValueError("Review expired")
        records = validate(db, raw, TRACKS, "tracks_v1")
        by_id = {f["properties"]["OBJECTID"]: f for f in records}
        reviews = [review]
        if northeast:
            regional = json.loads((HERE / "northeast.json").read_text())
            if regional["sha256"] != TRACKS["sha256"]:
                raise ValueError("Unreviewed northeast source")
            reviews.extend(dict(r, direction="both") for r in regional["sections"])
        lines = {
            r["track"]: reviewed_line(by_id[r["track"]], r.get("parts", [0]))
            for r in reviews
        }
        if not lines[15200]["pcn"]:
            raise ValueError("Incompatible Lornie source")
        graph = compile_graph(db, lines, reviews)
        if not graph["edges"]:
            raise ValueError("No eligible paths")
        graph.update(
            schema="routing.v1",
            processor="lornie_v1",
            source=dict(TRACKS, version=metadata["version"]),
            review=review,
            expires=expires.isoformat(),
            warning="Lornie trial only. No field verification or live closure feed.",
        )
        if northeast:
            graph.update(
                processor="northeast_v1",
                reviewedTracks=list(lines),
                regionalReview=regional,
                warning="Selected sections only. PCN follows NParks Tracks. No field verification or live closure feed.",
            )
        if attribute_schema == graph["source"]["schema"]:
            graph["attributes"] = {"schema": attribute_schema, "pcn": True}
        else:
            for edge in graph["edges"]:
                edge.pop("attributes", None)
        payload = json.dumps(
            graph, sort_keys=True, allow_nan=False, separators=(",", ":")
        )
        version = sha256(payload.encode()).hexdigest()
        db.execute(
            "insert into routing_versions values (%s,%s,%s,%s) on conflict do nothing",
            (version, metadata["version"], expires, payload),
        )
        db.execute(
            "insert into routing_active(version) values (%s) "
            "on conflict(singleton) do update set version = excluded.version",
            (version,),
        )
        record_check(db, "routing_graph", version)
        return version


if __name__ == "__main__":
    import argparse

    import psycopg

    parser = argparse.ArgumentParser()
    parser.add_argument("--northeast", action="store_true")
    args = parser.parse_args()
    with psycopg.connect() as db:
        print(publish_graph(db, northeast=args.northeast))
