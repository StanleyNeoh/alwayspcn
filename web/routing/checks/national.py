# /// script
# requires-python = ">=3.12"
# dependencies = ["scipy==1.16.3"]
# ///
"""Check best scores against SciPy on a downloaded Singapore graph.

Probes use exact graph nodes. They do not verify access tags or partial links.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

# Pick actual network nodes near these places in longitude, latitude order.
trips = {
    "Jurong-East–Clementi": ((103.742, 1.333), (103.765, 1.315)),
    "Woodlands–Yishun": ((103.786, 1.437), (103.835, 1.429)),
    "Punggol–Pasir-Ris": ((103.903, 1.405), (103.949, 1.373)),
    "Marina-Bay–East-Coast": ((103.859, 1.284), (103.926, 1.307)),
    "Tampines–Bishan": ((103.945, 1.353), (103.848, 1.351)),
}


def probes(path):
    envelope = json.loads(path.read_bytes())
    graph = json.loads(envelope["payload"])["compact"]
    xy = np.asarray(graph["xy"]).reshape(-1, 2)
    links = np.asarray(graph["links"]).reshape(-1, 5)
    a, b, flags = links[:, [0, 1, 3]].astype(int).T
    both = (flags & 15) == 15
    eligible = np.unique(np.r_[a[both], b[both]])

    def nearest(point):
        squared = ((xy[eligible] - point) ** 2).sum(axis=1)
        return int(eligible[squared.argmin()])

    pairs = [(name, nearest(x), nearest(y)) for name, (x, y) in trips.items()]
    for mode, forward, reverse in [("walking", 1, 2), ("cycling", 4, 8)]:
        f = (flags & forward) != 0
        r = (flags & reverse) != 0
        keys = np.r_[a[f], b[r]] * len(xy) + np.r_[b[f], a[r]]
        # CSR sums duplicate entries. Keep the cheapest parallel arc instead.
        order = keys.argsort()
        offsets = np.r_[0, np.flatnonzero(np.diff(keys[order])) + 1]
        rows, cols = divmod(keys[order[offsets]], len(xy))
        categories = np.array(graph["pathTypes"])[flags >> 6]
        labels = np.where(flags & 16, "pcn", categories)
        if mode == "cycling":
            labels = np.where(flags & 32, "footpath", labels)
        neutral = dict.fromkeys([*graph["pathTypes"], "pcn"], 1)
        defaults = {
            "pcn": 0.5,
            "cycling_path": 1,
            "footpath": 3,
            "road_local": 2.5,
            "road_secondary": 2.2,
            "road_major": 2.5,
        }
        for variant, penalties in [
            ("distance", neutral),
            ("default", defaults),
            ("custom", dict(defaults, pcn=3, cycling_path=0.2, road_local=1.15)),
        ]:
            rates = np.zeros(len(labels))
            for label, rate in penalties.items():
                rates[labels == label] = rate
            assert np.all(rates > 0)
            costs = links[:, 2] * rates
            minima = np.minimum.reduceat(np.r_[costs[f], costs[r]][order], offsets)
            matrix = csr_matrix((minima, (rows, cols)), shape=(len(xy), len(xy)))
            for name, start, end in pairs:
                expected = dijkstra(matrix, directed=True, indices=start)[end]
                if not np.isfinite(expected):
                    raise ValueError(f"{name} disconnected for {mode}")
                yield {
                    "name": name,
                    "mode": mode,
                    "start": start,
                    "end": end,
                    "variant": variant,
                    "penalties": penalties,
                    "expected": float(expected),
                }


path = Path(sys.argv[1])
subprocess.run(
    ["bun", Path(__file__).with_suffix(".ts"), path],
    input=json.dumps(list(probes(path))),
    text=True,
    check=True,
)
