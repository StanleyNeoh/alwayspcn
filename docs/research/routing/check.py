from benchmark import route

# origin, destination, distance, mode bits (walk 1, cycle 2), attribute
edges = [(1, 2, 100, 3, 0), (1, 3, 55, 3, 1), (3, 2, 65, 3, 1), (1, 2, 1, 2, 0)]
assert [
    route(edges, a, b, mode, closed)
    for a, b, mode, closed in [
        (1, 2, 1, None),
        (1, 2, 2, None),
        (2, 1, 1, None),
        (1, 2, 1, (1, 2)),
    ]
] == [100, 1, None, 120]
assert [
    route(edges, 1, 2, weight=w, model=model)
    for w, model in [(1, "linear"), (1, "exp"), (-1, "linear"), (-1, "exp")]
] == [60, 60, 100, 100]
from benchmark import server

assert server(
    edges,
    [
        (1, 2, 1, None, 0, "linear"),
        (1, 2, 2, None, 0, "linear"),
        (2, 1, 1, None, 0, "linear"),
        (1, 2, 1, (1, 2), 0, "linear"),
        (1, 2, 1, None, 1, "linear"),
        (1, 2, 1, None, 1, "exp"),
    ],
) == [100, 1, None, 120, 60, 60]

from tempfile import TemporaryDirectory

from benchmark import load, package

with TemporaryDirectory() as work:
    # Both endpoints in partition 1. The only eligible detour passes through 2.
    sample = [(101, 201, 100, 1, 0), (101, 302, 50, 1, 1), (302, 201, 70, 1, 1)]
    package(sample, work)
    for part in (False, True):
        assert route(load(work, part), 101, 201, weight=1) == 60

import sys

from benchmark import singapore

if len(sys.argv) > 1:
    sample = list(singapore(*sys.argv[1:3]))
    package(sample, sys.argv[3])
    print(len(sample))
    assert len(sample) > 100000
