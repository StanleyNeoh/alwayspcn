import json
from datetime import date
from hashlib import sha256
from pathlib import Path

from psycopg.types.json import Jsonb

HERE = Path(__file__).parent
TRACKS = json.loads((HERE / "tracks.json").read_text())
LOOP = json.loads((HERE / "loop.json").read_text())


def validate(db, data, definition, processor):
    if (
        definition["schema"] != "pcn.v1"
        or definition["processor"] != processor
        or definition["dependencies"]
        or definition["id"] != "pcn_paths"
    ):
        raise ValueError("Incompatible publication definition")
    if (
        definition["licence"] != "Singapore Open Data Licence 1.0"
        or definition["licenceUrl"] != "https://data.gov.sg/open-data-licence"
        or not {"retain", "transform", "display", "redistribute"}.issubset(
            definition["uses"]
        )
        or not definition["attribution"]
        or not definition["sourceUrl"]
        or definition["sha256"] != sha256(data).hexdigest()
    ):
        raise ValueError("Source or use outside reviewed licence")
    if (
        date.fromisoformat(definition["accessed"])
        > db.execute("select current_date").fetchone()[0]
        or type(definition.get("warnDays")) is not int
        or type(definition.get("expireDays")) is not int
        or not 0 < definition["warnDays"] < definition["expireDays"] < 2**31
    ):
        raise ValueError("Invalid freshness policy or access date")

    collection = json.loads(data)
    features = collection["features"]
    if collection["type"] != "FeatureCollection" or any(
        f["type"] != "Feature" for f in features
    ):
        raise ValueError("Expected GeoJSON features")
    return features


def publish(db, data: bytes, definition=TRACKS, loops=None, supplement=LOOP):
    features = validate(db, data, definition, "tracks_v1")
    references = []
    identity = dict(definition)
    if loops is not None:
        references = validate(db, loops, supplement, "loop_v1")
        if not references or any(
            definition[key] != supplement[key]
            for key in ("accessed", "licence", "licenceUrl", "warnDays", "expireDays")
        ):
            raise ValueError(
                "Expected loop lines with matching attribution date and policy"
            )
        identity["supplement"] = supplement
    version = sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()
    paths = [f for f in features if f["properties"]["PARK_TYPE"] == "Park Connector"]
    if not paths:
        raise ValueError("No park connectors")
    metadata = {
        **identity,
        "version": version,
        "lineage": {
            "sha256": definition["sha256"],
            "processor": definition["processor"],
        },
        "assessment": {
            "method": "Count permissions on Park Connector features",
            "sourceFeatures": len(features),
            "connectors": len(paths),
            "unknownCycling": sum(
                f["properties"]["ALLOW_CYCLING"] is None for f in paths
            ),
            "noCycling": sum(f["properties"]["ALLOW_CYCLING"] == "N" for f in paths),
            "conclusion": "Display reported permissions only",
            "limitations": "Null means unknown. Connectivity and traversability unverified.",
        },
    }
    if references:
        metadata["assessment"]["indicativeLoopFeatures"] = len(references)
        metadata["lineage"]["supplement"] = supplement["sha256"]
    with db.transaction():
        inserted = db.execute(
            "insert into pcn_versions values (%s,%s,%s) on conflict do nothing",
            (version, Jsonb(metadata), data),
        ).rowcount
        if inserted:
            if references:
                db.execute(
                    "insert into pcn_loop_sources values (%s,%s)", (version, loops)
                )
            with db.cursor().copy("copy pcn_segments from stdin") as rows:
                # Negative keys keep Loop IDs separate from positive Tracks IDs.
                for feature in references:
                    props = feature["properties"]
                    rows.write_row(
                        (
                            version,
                            -positive_id(props),
                            props["PARK"],
                            props["PCN_LOOP"],
                            None,
                            None,
                            json.dumps(feature["geometry"]),
                        )
                    )
                for feature in paths:
                    props = feature["properties"]
                    rows.write_row(
                        (
                            version,
                            positive_id(props),
                            props["PARK"],
                            props["TYPE"],
                            props["ALLOW_WALKING"],
                            props["ALLOW_CYCLING"],
                            json.dumps(feature["geometry"]),
                        )
                    )
        db.execute(
            "insert into pcn_active(version) values (%s) "
            "on conflict (singleton) do update set version = excluded.version",
            (version,),
        )
    return version


def positive_id(props):
    value = props["OBJECTID"]
    if type(value) is not int or value <= 0:
        raise ValueError("Expected positive source OBJECTID")
    return value


def publish_file(path, loop_path=None):
    import psycopg

    with psycopg.connect() as db:
        return publish(
            db,
            Path(path).read_bytes(),
            loops=Path(loop_path).read_bytes() if loop_path else None,
        )


if __name__ == "__main__":
    import sys

    print(publish_file(*sys.argv[1:]))
