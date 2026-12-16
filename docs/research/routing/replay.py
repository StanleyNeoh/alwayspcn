"""Run Routing against independent NetworkX optima on ranked component files."""

import json
import subprocess
import sys
from pathlib import Path

import networkx as nx


def probe(graph, rank, mode):
    network = nx.MultiDiGraph()
    for edge in graph["edges"]:
        if mode not in edge["modes"]:
            continue
        metres = edge["metres"]
        pcn = edge.get("attributes", {}).get("pcn", graph["attributes"]["pcn"])
        network.add_edge(
            edge["from"], edge["to"], neutral=metres,
            preferred=metres / 2 if pcn is True else metres,
        )

    def farthest(node):
        distances = nx.single_source_dijkstra_path_length(network, node, weight="neutral")
        return max(distances, key=lambda n: (distances[n], n))

    start = farthest(min(network))
    end = farthest(start)
    return dict(
        rank=rank, mode=mode, start=start, end=end,
        neutral=nx.dijkstra_path_length(network, start, end, weight="neutral"),
        preferred=nx.dijkstra_path_length(network, start, end, weight="preferred"),
    )


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    probes = []
    for rank in range(1, 21):
        graph = json.loads((directory / f"{rank}.json").read_bytes())
        for mode in ("walking", "cycling"):
            probes.append(probe(graph, rank, mode))
    subprocess.run(
        ["bun", Path(__file__).with_suffix(".ts"), directory],
        input=json.dumps(probes), text=True, check=True,
    )
