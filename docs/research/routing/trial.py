import sys
import time
from pathlib import Path

from benchmark import load, route
from cases import cases, start

work, delivery, action = sys.argv[1:]
marker = Path(work) / "loading"
if action == "startup" and marker.exists():
    print("interrupted, skip initialization")
    sys.exit()
marker.touch()
import resource

begin = time.perf_counter()


def report(*args):
    print(
        *args,
        resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        round((time.perf_counter() - begin) * 1000, 2),
    )


report("startup")
graph = load(work, delivery == "parts", report)
if action == "kill":
    import os

    graph(start)
    os.kill(os.getpid(), 9)
for case in cases:
    t = time.perf_counter()
    cost = route(graph, *case)
    print("route", cost, round(1000 * (time.perf_counter() - t), 2))
    report("search")
marker.unlink()
