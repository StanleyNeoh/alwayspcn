"""Compare full-resolution display groups in projected metres."""

from collections import Counter

import numpy as np
import shapely


def _outside_metres(line, masks):
    # Subtract each nearby buffer once. Overlapping masks cannot double-count
    # coverage, and two nearby endpoints do not imply coverage between them.
    for mask in masks.geometries.take(masks.query(line, predicate="intersects")):
        line = line.difference(mask)
        if line.is_empty:
            return 0
    return line.length


def compare(layers, reference):
    """Measure each group against the other reference groups, never itself."""
    vertices = {
        key: set(map(tuple, shapely.get_coordinates(lines)))
        for key, lines in layers.items()
    }
    occurrences = Counter(point for key in reference for point in vertices[key])
    results = {}
    for key, lines in layers.items():
        required = 2 if key in reference else 1
        results[key] = {
            "features": len(lines),
            "metres": round(float(shapely.length(lines).sum()), 2),
            "distinctVertices": len(vertices[key]),
            "sharedVertices": sum(
                occurrences[point] >= required for point in vertices[key]
            ),
        }

    paths = {key: shapely.STRtree(layers[key]) for key in reference}
    for radius in (5, 15):
        buffers = {
            key: shapely.buffer(layers[key], radius, quad_segs=16) for key in reference
        }
        for key, lines in layers.items():
            peers = sorted(reference - {key})
            points = shapely.points(list(vertices[key]))
            covered = np.zeros(len(points), dtype=bool)
            by_group = {}
            for peer in peers:
                hits, _ = paths[peer].query(
                    points, predicate="dwithin", distance=radius
                )
                covered[hits] = True
                by_group[peer] = len(np.unique(hits))
            masks = shapely.STRtree([mask for k in peers for mask in buffers[k]])
            gaps = [_outside_metres(line, masks) for line in lines]
            results[key][f"within{radius}m"] = {
                "vertices": int(np.count_nonzero(covered)),
                "verticesByGroup": by_group,
                "fullFeatures": gaps.count(0),
                "outsideMetres": round(sum(gaps), 2),
            }
    return results
