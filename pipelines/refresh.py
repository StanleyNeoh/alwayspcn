"""Build independent, versioned PCN assessments from published data."""

import json
from graphlib import TopologicalSorter
from hashlib import sha256

from psycopg.types.json import Jsonb

from pipelines.publication import TRACKS, record_check


def levels(definitions):
    graph = TopologicalSorter()
    for name, definition in definitions.items():
        for parent, schema in definition["dependencies"].items():
            if parent not in definitions or definitions[parent]["schema"] != schema:
                raise ValueError(f"{name} requires {parent} {schema}")
        graph.add(name, *definition["dependencies"])
    depths = {}
    for name in graph.static_order():
        depths[name] = 1 + max(
            (depths[parent] for parent in definitions[name]["dependencies"]), default=0
        )
    return depths


DEFINITIONS = {
    "pcn_paths": dict(TRACKS, dependencies={}),
    "pcn_permissions": {
        "dependencies": {"pcn_paths": "pcn.v1"},
        "schema": "permissions.v1",
        "processor": "permissions",
        "validation": "counts.v1",
    },
    "pcn_reviews": {
        "dependencies": {"pcn_paths": "pcn.v1"},
        "schema": "reviews.v1",
        "processor": "reviews",
        "validation": "counts.v1",
    },
    "pcn_summary": {
        "dependencies": {
            "pcn_permissions": "permissions.v1",
            "pcn_reviews": "reviews.v1",
        },
        "schema": "summary.v1",
        "processor": "summary",
        "validation": "counts.v1",
    },
}


def current(db, name):
    if name == "pcn_paths":
        row = db.execute(
            "select metadata from pcn_versions join pcn_active using(version)"
        ).fetchone()
    else:
        row = db.execute(
            """select publication from pcn_assessments
               join pcn_current_assessment using(dataset, version) where dataset=%s""",
            (name,),
        ).fetchone()
    return row[0] if row else None


def _project(name, parents):
    if name == "pcn_permissions":
        counts = parents["pcn_paths"]["assessment"]
        return [counts[k] for k in ("connectors", "unknownCycling", "noCycling")]
    if name == "pcn_reviews":
        return parents["pcn_paths"].get("sectionReviews", [])
    return {k: v["data"] for k, v in parents.items()}


def _permissions(values):
    total, unknown, prohibited = values
    return {
        "allowed": total - unknown - prohibited,
        "unknown": unknown,
        "prohibited": prohibited,
    }


def _reviews(values):
    return {
        status: sum(len(r["ids"]) for r in values if r["status"] == status)
        for status in ("existing", "planned")
    }


def _summary(values):
    counts = values["pcn_permissions"]
    return {
        "connectors": sum(counts.values()),
        "knownCycling": counts["allowed"] + counts["prohibited"],
        "reviewed": sum(values["pcn_reviews"].values()),
    }


PROCESSORS = {"permissions": _permissions, "reviews": _reviews, "summary": _summary}


def _digest(value):
    return sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def _build(db, name, definitions, processors, forced, observed):
    definition = definitions[name]
    # Serialize only workers for this output. Read published inputs after waiting.
    db.execute(
        "select pg_advisory_xact_lock(hashtext(current_schema()),hashtext(%s))", (name,)
    )
    parents = {k: current(db, k) for k in definition["dependencies"]}
    observed.extend(parents.items())
    if not all(parents.values()):
        return False
    for parent, publication in parents.items():
        if (
            publication.get("definition", publication)["schema"]
            != definition["dependencies"][parent]
        ):
            raise ValueError(f"Incompatible published schema for {parent}")
    dates = {p["accessed"] for p in parents.values()}
    if definition.get("sameAccess") and len(dates) > 1:
        return False
    accessed = min(dates)
    synced = definition.get("sameAccess") or any(
        d.get("sameAccess") and name in d["dependencies"] for d in definitions.values()
    )
    values = _project(name, parents)
    key = _digest([definition, values, accessed if synced else None])
    previous = current(db, name)
    if not forced and previous and previous["key"] == key:
        record_check(db, name, previous["version"])
        return False
    result = _materialize(
        db, name, definition, parents, processors, values, accessed, key
    )
    version = result["version"]
    db.execute(
        """insert into pcn_current_assessment values (%s,%s)
                on conflict(dataset) do update set version=excluded.version""",
        (name, version),
    )
    return True


def refresh(
    db, definitions=DEFINITIONS, *, force=(), targets=None, processors=PROCESSORS
):
    order = levels(definitions)
    selected = [
        name
        for name in order
        if definitions[name]["dependencies"] and (targets is None or name in targets)
    ]
    built = []
    while True:
        # Publication heads are durable, coalesced requests. Never clear a pending flag.
        observed = []
        for name in selected:
            with db.transaction():
                if _build(db, name, definitions, processors, name in force, observed):
                    built.append(name)
        if all(publication == current(db, parent) for parent, publication in observed):
            return built
        force = ()


def _materialize(db, name, definition, parents, processors, values, accessed, key):
    inputs = {k: v["version"] for k, v in parents.items()}
    if name == "pcn_reviews" and values:
        inputs["section_reviews"] = _digest(values)
    version = _digest([key, inputs])
    data = processors[definition["processor"]](values)
    if any(type(n) is not int or n < 0 for n in data.values()) or sum(
        data.values()
    ) < definition.get("config", {}).get("minimum", 0):
        raise ValueError(f"Invalid counts for {name}")
    result = {
        "accessed": accessed,
        "version": version,
        "key": key,
        "inputs": inputs,
        "definition": definition,
        "data": data,
    }
    db.execute(
        "insert into pcn_assessments values (%s,%s,%s) on conflict do nothing",
        (name, version, Jsonb(result)),
    )
    record_check(db, name, version)
    return result


def backfill(db, version):
    """Rebuild historical counts without moving any publication pointer."""
    with db.transaction():
        row = db.execute(
            "select metadata from pcn_versions join recoverable_paths using(version) "
            "where version=%s",
            (version,),
        ).fetchone()
        if not row:
            raise ValueError("Ineligible backfill version")
        outputs = {"pcn_paths": row[0]}
        for name in levels(DEFINITIONS):
            if name == "pcn_paths":
                continue
            definition = DEFINITIONS[name]
            parents = {k: outputs[k] for k in definition["dependencies"]}
            values = _project(name, parents)
            outputs[name] = _materialize(
                db,
                name,
                definition,
                parents,
                PROCESSORS,
                values,
                row[0]["accessed"],
                _digest([definition, values, None]),
            )
        return outputs["pcn_summary"]
