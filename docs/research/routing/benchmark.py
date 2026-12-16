import heapq
from collections import defaultdict


def route(edges, start, end, mode=1, closed=None, weight=0, model="linear"):
    if callable(edges):
        outgoing = edges
    else:
        graph = defaultdict(list)
        for a, b, d, m, x in edges:
            graph[a].append((b, d, m, x))
        outgoing = graph.__getitem__
    queue = [(0, start)]
    seen = set()
    while queue:
        cost, a = heapq.heappop(queue)
        if a == end:
            return cost
        if a in seen:
            continue
        seen.add(a)
        for b, d, m, x in outgoing(a):
            if b not in seen and m & mode and (a, b) != closed:
                w = max(-1, min(1, weight * x))
                d *= 1 - w / 2 if model == "linear" else 2**-w
                heapq.heappush(queue, (cost + d, b))


def server(edges, requests):
    import subprocess
    import tempfile

    with tempfile.TemporaryFile(mode="w+") as sql:
        print(
            "CREATE TEMP TABLE ways(id serial, source bigint,target bigint,d int,m int,x int);",
            file=sql,
        )
        print("COPY ways(source,target,d,m,x) FROM STDIN;", file=sql)
        for row in edges:
            print(*row, sep="\t", file=sql)
        print(r"\.", file=sql)
        print(r"\timing on", file=sql)
        for start, end, mode, closed, w, model in requests:
            w = max(-1, min(1, w))
            factor = (
                f"(1.0-({w})*x/2.0)"
                if model == "linear"
                else f"power(2.0::float8,-({w})*x)"
            )
            exclude = f"AND (source,target) <> {closed}" if closed else ""
            print(
                f"""SELECT agg_cost FROM pgr_dijkstra($$
                SELECT id,source,target,d*{factor} AS cost FROM ways WHERE (m & {mode})<>0 {exclude}
                $$,{start},{end},true) WHERE edge=-1;""",
                file=sql,
            )
        sql.seek(0)
        lines = subprocess.check_output(
            ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"], stdin=sql, text=True
        )
    scores = []
    value = None
    for line in lines.splitlines():
        if line.startswith("Time:"):
            print(line, value)
            scores.append(value)
            value = None
        else:
            value = float(line)
    return scores


import gzip
from pathlib import Path
from struct import Struct

record = Struct("<QQIBB")


def package(edges, work):
    parts = defaultdict(bytearray)
    for row in edges:
        parts[row[0] % 100].extend(record.pack(*row))
    for key, data in [*parts.items(), ("all", b"".join(parts.values()))]:
        (Path(work) / f"{key}.gz").write_bytes(gzip.compress(data, 6, mtime=0))


def load(work, part, report=lambda *args: None):
    from functools import cache

    @cache
    def read(key):
        compressed = (Path(work) / f"{key}.gz").read_bytes()
        report("read", key, len(compressed))
        data = gzip.decompress(compressed)
        report("inflate", key, len(data))
        graph = defaultdict(list)
        for a, b, d, m, x in record.iter_unpack(data):
            graph[a].append((b, d, m, x))
        report("index", key, len(graph))
        return graph

    return lambda a: read(a % 100 if part else "all").get(a, ())


def singapore(pbf, mask):
    import math
    from itertools import pairwise

    import osmium
    import shapely

    region = shapely.from_geojson(Path(mask).read_text())
    shapely.prepare(region)
    nodes = {}
    ways = (
        osmium.FileProcessor(pbf)
        .with_locations()
        .with_filter(
            osmium.filter.TagFilter(
                *[
                    ("highway", h)
                    for h in ["path", "cycleway", "footway", "pedestrian", "steps"]
                ]
            )
        )
    )
    for way in ways:
        if not way.is_way():
            continue
        t = way.tags
        deny = ("private", "no", "customers")
        if t.get("access") in deny:
            continue
        walk = int(t.get("foot") not in deny)
        bike = 2 * int(
            t.get("bicycle") not in deny and t["highway"] in ("cycleway", "path")
        )
        x = int(t["highway"] == "cycleway")
        for u, v in pairwise(way.nodes):
            for n in (u, v):
                if n.ref not in nodes:
                    nodes[n.ref] = (
                        (n.lon, n.lat)
                        if shapely.contains_xy(region, n.lon, n.lat)
                        else None
                    )
            if not nodes[u.ref] or not nodes[v.ref]:
                continue
            d = round(11110000 * math.dist(nodes[u.ref], nodes[v.ref]))
            if d <= 0:
                continue
            a, b = [n.ref * 100 + int((n.lon - 103) * 20) for n in (u, v)]
            for source, target, direction in [(a, b, "-1"), (b, a, "yes")]:
                m = 0 if t.get("oneway:foot") == direction else walk
                m |= (
                    0 if t.get("oneway:bicycle", t.get("oneway")) == direction else bike
                )
                if m:
                    yield source, target, d, m, x
