import json
from datetime import date
from hashlib import sha256
from pathlib import Path

from psycopg.types.json import Jsonb

HERE = Path(__file__).parent
TRACKS = json.loads((HERE / "tracks.json").read_text())
LOOP = json.loads((HERE / "loop.json").read_text())


URA = json.loads((HERE / "ura.json").read_text())
# Keep 32-bit Tracks and Loop IDs stable. Each plan dataset has a separate range.
PLAN = {
    "connectors": (2**32, "CLASSIFCTN", {"PCN", "RIR", "RAIL CORRIDOR"}),
    "cycling": (2**33, "PRP_STATUS", {"EXISTING", "PLANNED"}),
}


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


def publish(
    db,
    data: bytes,
    definition=TRACKS,
    loops=None,
    supplement=LOOP,
    *,
    plan=None,
    definitions=URA,
    reviews=(),
    urgent=False,
):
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
    plan_rows = []
    if plan:
        if plan.keys() != PLAN.keys():
            raise ValueError("Expected both Master Plan files")
        for key, (offset, field, allowed) in PLAN.items():
            source = definitions[key]
            records = validate(db, plan[key], source, key + "_v1")
            if not records or any(
                source[k] != definition[k]
                for k in ("accessed", "licence", "licenceUrl", "warnDays", "expireDays")
            ):
                raise ValueError("Empty plan or incompatible publication policy")
            for record in records:
                props = record["properties"]
                if props[field] not in allowed:
                    raise ValueError("Unknown Master Plan category")
                plan_rows.append(
                    (
                        offset + positive_id(props),
                        None,
                        props[field],
                        None,
                        None,
                        json.dumps(record["geometry"]),
                    )
                )
        identity["plan"] = definitions
        identity["reconciliation"] = "exact_plan_v1"
    if reviews:
        identity["sectionReviews"] = reviews
    version = sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()
    paths = [f for f in features if f["properties"]["PARK_TYPE"] == "Park Connector"]
    if not paths:
        raise ValueError("No park connectors")
    metadata = {
        "sourceBytes": len(data),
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
    if plan:
        metadata["assessment"]["masterPlanFeatures"] = len(plan_rows)
        metadata["lineage"]["plan"] = {k: definitions[k]["sha256"] for k in plan}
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
            for key, raw in (plan or {}).items():
                db.execute(
                    "insert into pcn_plan_sources values (%s,%s,%s)",
                    (version, key, raw),
                )
            with db.cursor().copy(
                "copy pcn_segments(version,id,name,path_type,walking,cycling,geom) from stdin"
            ) as rows:
                for row in plan_rows:
                    rows.write_row((version, *row))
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
            if plan:
                reconcile_plan(db, version)
            for review in reviews:
                apply_review(db, version, identity, review)
        db.execute(
            "insert into pcn_active(version) values (%s) "
            "on conflict (singleton) do update set version = excluded.version",
            (version,),
        )
        record_check(db, "pcn_paths", version)
        if urgent:
            from pipelines.refresh import refresh

            refresh(db)
    return version


def record_check(db, dataset, version):
    db.execute(
        """insert into dataset_checks(dataset,version) values (%s,%s)
           on conflict(dataset,version) do update set checked=clock_timestamp()""",
        (dataset, version),
    )


def apply_review(db, version, identity, review):
    from urllib.parse import urlsplit

    dataset = review["dataset"]
    if dataset == "loop":
        source = identity.get("supplement")
    elif dataset == "connectors":
        source = identity.get("plan", {}).get("connectors")
    else:
        raise ValueError("Expected Loop or PCN")
    url = urlsplit(review["url"])
    if (
        not source
        or source["sha256"] != review["sha256"]
        or review["status"] not in ("existing", "planned")
        or not review["ids"]
        or not review["title"]
        or not review["note"]
        or url.scheme != "https"
        or url.hostname
        not in ("pcn.nparks.gov.sg", "www.nparks.gov.sg", "www.ura.gov.sg")
        or date.fromisoformat(review["checked"])
        > db.execute("select current_date").fetchone()[0]
    ):
        raise ValueError("Invalid or mismatched section evidence")
    for oid in review["ids"]:
        if type(oid) is not int or not 0 < oid < 2**31:
            raise ValueError("Invalid section ID")
        key = -oid if dataset == "loop" else PLAN["connectors"][0] + oid
        changed = db.execute(
            """update pcn_segments set review=%s
            where version=%s and id=%s and review is null
              and (id<0 or path_type='PCN')""",
            (Jsonb(review), version, key),
        )
        if changed.rowcount != 1:
            raise ValueError("Missing or repeated reviewed section")


def reconcile_plan(db, version):
    # Compare complete, unclipped geometries. Keep connector classes distinct.
    db.execute(
        """
        with matches as materialized (
          select min(id) as kept, array_agg(id order by id) as ids,
                 case when count(distinct path_type) > 1 then 'CONFLICT'
                      else min(path_type) end as category
          from pcn_segments
          where version = %s and id >= 4294967296
          group by case when id < 8589934592 then path_type else 'cycling' end,
                   ST_AsEWKB(ST_Normalize(geom))
          having count(*) > 1
        ), merged as (
          update pcn_segments s set path_type = m.category,
            source_ids = array(select x %% 4294967296 from unnest(m.ids) x order by x)
          from matches m where s.version = %s and s.id = m.kept
          returning m.ids[2:] as redundant
        )
        delete from pcn_segments where version = %s
        and id in (select unnest(redundant) from merged)
    """,
        (version, version, version),
    )


def positive_id(props):
    value = props["OBJECTID"]
    if type(value) is not int or not 0 < value < 2**31:
        raise ValueError("Expected positive source OBJECTID")
    return value


def publish_file(
    path, loop_path=None, connector_path=None, cycling_path=None, *, derive=True
):
    import psycopg

    plan = {}
    if connector_path or cycling_path:
        if not connector_path or not cycling_path:
            raise ValueError("Expected both Master Plan paths")
        plan = {
            "connectors": Path(connector_path).read_bytes(),
            "cycling": Path(cycling_path).read_bytes(),
        }
    reviews = [
        r
        for r in json.loads((HERE / "sections.json").read_text())
        if (r["dataset"] == "loop" and loop_path)
        or (r["dataset"] == "connectors" and plan)
    ]
    with psycopg.connect() as db:
        version = publish(
            db,
            Path(path).read_bytes(),
            plan=plan,
            reviews=reviews,
            loops=Path(loop_path).read_bytes() if loop_path else None,
        )

    if derive:
        from pipelines.refresh import refresh

        with psycopg.connect(autocommit=True) as worker:
            refresh(worker)
    return version


if __name__ == "__main__":
    import sys

    print(publish_file(*sys.argv[1:]))
