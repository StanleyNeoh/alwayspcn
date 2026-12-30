"""Private audit of the Sengkang split. Never write a graph."""

import json
import sys
from math import fsum
from pathlib import Path

import osmium

from docs.research.osm import components, read_inputs, verify_digest

junction = 1754672451
source, directory = map(Path, sys.argv[1:])
verify_digest(source)


class Trace(osmium.SimpleHandler):
    def way(self, way):
        if any(node.ref == junction for node in way.nodes):
            print(way.id, way.nodes[0].ref, way.nodes[-1].ref, dict(way.tags))


Trace().apply_file(str(source))
data = read_inputs(source, (103.59, 1.16, 104.10, 1.48))
print(data["nodes"][junction], data["tags"].get(junction, {}))
ranks = [json.loads((directory / f"{i}.json").read_text()) for i in (1, 3)]


def segments(graph):
    return {
        (e["from"], e["to"], e["way"], e["metres"])
        for e in graph["edges"]
        if e["from"] < e["to"]
    }


def relevant():
    for graph in components(**data, quarantine={}):
        if {"1754662917", "5184771938"}.intersection(graph["nodes"]):
            yield graph


assert list(relevant()) == ranks
assert [item for item in data["roads"] if item[0] == junction] == [
    (junction, "construction")
]
# Test through movement only. No construction way enters the path set.
data["roads"].remove((junction, "construction"))
(merged,) = relevant()
assert set(merged["nodes"]) == set(ranks[0]["nodes"]) | set(ranks[1]["nodes"]) | {
    str(junction)
}
before = segments(ranks[0]) | segments(ranks[1])
after = segments(merged)
assert before < after
print(sorted(after - before))
print(len(merged["nodes"]), len(after), fsum(s[-1] for s in after))
