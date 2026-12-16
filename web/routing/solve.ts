import type { Graph, Mode } from "./graph";

import { attributes, score, type Weights } from "./profile";

type Point = [number, number];
export interface Request {
  mode: Mode;
  weights?: Weights;
  origin: Point;
  destination: Point;
}
type Edge = Graph["edges"][number];

// Local tangent plane approximation for the bounded Singapore trial.
function project([lng, lat]: Point, [x, y]: Point, [u, v]: Point) {
  const scale = Math.cos((lat * Math.PI) / 180) * 111320;
  const dx = (u - x) * scale,
    dy = (v - y) * 110574;
  const px = (lng - x) * scale,
    py = (lat - y) * 110574;
  const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy)));
  const point: Point = [x + t * (u - x), y + t * (v - y)];
  return { point, t, distance: Math.hypot(px - t * dx, py - t * dy) };
}

function snap(nodes: Graph["nodes"], edges: Edge[], input: Point, id: string) {
  let nearest;
  for (const edge of edges) {
    const projection = project(input, nodes[edge.from], nodes[edge.to]);
    if (!nearest || projection.distance < nearest.distance)
      nearest = { ...projection, ...edge };
  }
  if (!nearest || !(nearest.distance <= 30))
    throw new Error("Choose a point within 30 m of an eligible path.");
  const { from, to, point, t } = nearest;
  if (t === 0) return from;
  if (t === 1) return to;
  // Split both directions, keeping coincident but unrelated levels separate.
  nodes[id] = point;
  for (const edge of [...edges]) {
    const fraction =
      edge.from === from && edge.to === to
        ? t
        : edge.from === to && edge.to === from
          ? 1 - t
          : undefined;
    if (fraction === undefined) continue;
    edges.push({ ...edge, from: id, metres: edge.metres * (1 - fraction) });
    edge.to = id;
    edge.metres *= fraction;
  }
  return id;
}

export function solve(
  graph: Graph,
  { mode, origin, destination, weights = {} }: Request,
) {
  const nodes = { ...graph.nodes };
  const edges = graph.edges
    .filter((e) => e.modes.includes(mode))
    .map((e) => ({ ...e }));
  const start = snap(nodes, edges, origin, "@start");
  const end = snap(nodes, edges, destination, "@end");
  if (start === end) throw new Error("Choose different points along the path.");
  const pending = new Set(Object.keys(nodes));
  const distance = new Map([[start, 0]]);
  const previous = new Map<string, Edge>();
  while (pending.size) {
    let current,
      best = Infinity;
    for (const node of pending) {
      const cost = distance.get(node) ?? Infinity;
      if (cost < best) {
        current = node;
        best = cost;
      }
    }
    if (current === undefined) break;
    pending.delete(current);
    if (current === end) {
      const geometry = [nodes[end]];
      let metres = 0;
      const segments: {
        metres: number;
        attributes: ReturnType<typeof attributes>;
      }[] = [];
      for (let node = end; node !== start;) {
        const edge = previous.get(node)!;
        metres += edge.metres;
        segments.unshift({
          metres: edge.metres,
          attributes: attributes(graph, edge),
        });
        node = edge.from;
        geometry.unshift(nodes[node]);
      }
      return {
        geometry,
        metres,
        score: best,
        segments,
        omitted: Object.keys(weights).filter(
          (key) =>
            weights[key] !== 0 && !Object.hasOwn(segments[0].attributes, key),
        ),
        minutes: Math.ceil(metres / (mode === "walking" ? 80 : 250)),
        version: graph.version,
        warning: graph.warning,
      };
    }
    for (const edge of edges) {
      if (edge.from !== current) continue;
      const cost = best + score(graph, edge, weights);
      if (cost < (distance.get(edge.to) ?? Infinity)) {
        distance.set(edge.to, cost);
        previous.set(edge.to, edge);
      }
    }
  }
  throw new Error("No connected path for this travel mode.");
}
