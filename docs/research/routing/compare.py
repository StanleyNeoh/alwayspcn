import gzip
import math
import sys
from pathlib import Path

from benchmark import load, record, route, server
from cases import cases, start, targets

work = Path(sys.argv[1])


def scores(name):
    return [
        float(row.split()[1])
        for row in (work / name).read_text().splitlines()
        if row.startswith("route ")
    ]


whole = scores("whole.log")
assert whole[15:] == [1342, 9413]
assert len(whole) == len(cases) and whole == scores("parts.log")
graph = load(work, True)
restricted = route(
    lambda n: graph(n) if n % 100 == start % 100 else (), start, targets[0]
)
print("restricted", restricted)
assert whole[0] == 35752 and restricted == 37067
remote = server(
    record.iter_unpack(gzip.decompress((work / "all.gz").read_bytes())), cases
)
assert len(remote) == len(whole)
assert all(math.isclose(a, b, rel_tol=1e-10) for a, b in zip(whole, remote))
