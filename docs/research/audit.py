"""Offline component audit, never used for publication."""

from math import fsum


def ranked(graphs):
    def metres(graph):
        return fsum(e["metres"] for e in graph["edges"] if e["from"] < e["to"])

    return sorted(((metres(g), g) for g in graphs), key=lambda item: -item[0])


def audit(path):
    from docs.research.osm import components, read_inputs, verify_digest

    verify_digest(path)
    import sys

    conflicts = {}
    inputs = read_inputs(path, (103.59, 1.16, 104.10, 1.48))
    results = ranked(components(**inputs, quarantine=conflicts))
    for pair, ways in conflicts.items():
        print("Excluded duplicate", *pair, "ways", *sorted(ways), file=sys.stderr)
    return results


def report(results, directory=None):
    import json

    if directory:
        directory.mkdir(parents=True, exist_ok=True)
    print("rank,km,nodes,segments,ways,example_way,example_node")
    for rank, (metres, graph) in enumerate(results, 1):
        edges = graph["edges"]
        ways = {e["way"] for e in edges}
        print(
            rank,
            f"{metres / 1000:.6f}",
            len(graph["nodes"]),
            len(edges) // 2,
            len(ways),
            edges[0]["way"],
            edges[0]["from"],
            sep=",",
        )
        if directory and rank <= 20:
            (directory / f"{rank}.json").write_text(json.dumps(graph))


if __name__ == "__main__":
    import argparse
    from pathlib import Path

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extract", type=Path)
    parser.add_argument(
        "--graphs", type=Path, help="Save the twenty longest components"
    )
    args = parser.parse_args()
    report(audit(args.extract), args.graphs)
