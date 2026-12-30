"""Render an offline figure for the pinned component audit, without map services."""

import json
import sys
from pathlib import Path

from docs.research.audit import audit


def position(point):
    lng, lat = point
    return [round((lng - 103.59) * 2000, 2), round((1.48 - lat) * 1986, 2)]


def render(graphs):
    longest, background = [], []
    for index, (metres, graph) in enumerate(graphs):
        nodes = graph["nodes"]
        lines = []
        marked = 0
        for edge in graph["edges"]:
            a, b = edge["from"], edge["to"]
            if a >= b:
                continue
            line = position(nodes[a]) + position(nodes[b])
            if index >= 20:
                background.append(line)
                continue
            pcn = bool(edge.get("attributes", {}).get("pcn"))
            if pcn:
                marked += edge["metres"]
            lines.append([*line, int(pcn)])
        if index < 20:
            longest.append([round(metres / 1000, 2), round(marked / 1000, 2), lines])
    # The figure labels and locations describe this one reviewed snapshot.
    if len(graphs) != 2429:
        raise ValueError("Review the updated inventory before plotting")
    template = Path(__file__).with_name("components.template.html").read_text()
    return template.replace(
        "TOPDATA", json.dumps(longest, separators=(",", ":"))
    ).replace("OTHERDATA", json.dumps(background, separators=(",", ":")))


if __name__ == "__main__":
    Path(sys.argv[2]).write_text(render(audit(Path(sys.argv[1]))))
