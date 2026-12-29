import { rateTable, type Penalties } from "./penalties";
import { legMessage } from "./unreachable";
import { compactNetwork } from "./compact";
import type { Graph, Mode } from "./graph";

import { attributes, score, type Weights } from "./profile";

type Point = [number, number];
export interface Request {
  mode: Mode;
  weights?: Weights;
  penalties?: Penalties;
  tolerance?: number;
  origin: Point;
  waypoints?: Point[];
  destination: Point;
}
export type Edge = Graph["edges"][number] & {
  original: [string, string];
  dismount?: boolean;
};

// Local tangent plane approximation for the bounded Singapore trial.
export function project([lng, lat]: Point, [x, y]: Point, [u, v]: Point) {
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

// Positive costs allow each ordered leg to be optimized independently.
// A small frontier suffices for the bounded shared-path network.
function shortestLeg(
  outgoing: Map<string, Edge[]>,
  start: string,
  end: string,
  cost: (e: Edge) => number,
) {
  const frontier = new Set([start]);
  const distances = new Map([[start, 0]]);
  const previous = new Map<string, Edge>();
  while (frontier.size) {
    let node = start,
      best = Infinity;
    for (const n of frontier) {
      const distance = distances.get(n)!;
      if (distance < best) {
        node = n;
        best = distance;
      }
    }
    if (node === end) {
      const path: Edge[] = [];
      while (node !== start) {
        const edge = previous.get(node)!;
        path.push(edge);
        node = edge.from;
      }
      return path.reverse();
    }
    frontier.delete(node);
    for (const edge of outgoing.get(node) ?? []) {
      const next = best + cost(edge);
      if (next >= (distances.get(edge.to) ?? Infinity)) continue;
      previous.set(edge.to, edge);
      distances.set(edge.to, next);
      frontier.add(edge.to);
    }
  }
}

export function alternatives(
  graph: Graph,
  {
    mode,
    origin,
    waypoints = [],
    destination,
    weights = {},
    penalties,
    tolerance = 0,
  }: Request,
) {
  if (penalties && (!graph.compact || Object.keys(weights).length))
    throw Error("Road penalties require a compatible network.");
  const nodes = { ...graph.nodes };
  const edges = graph.edges
    .filter((e) => e.modes.includes(mode))
    .map((e): Edge => ({ ...e, original: [e.from, e.to] }));
  function failed(leg: number, message: string) {
    return new Error(legMessage(waypoints.length + 1, leg, message));
  }
  const inputs = [origin, ...waypoints, destination];
  const compact =
    graph.compact &&
    compactNetwork(graph.compact, mode, inputs, nodes, project, failed);
  const stops =
    compact?.stops ??
    inputs.map((point, index) => {
      try {
        return snap(nodes, edges, point, "@stop" + index);
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        throw failed(Math.max(1, index), error.message);
      }
    });
  const outgoing = new Map<string, Edge[]>();
  for (const edge of edges) {
    if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
    outgoing.get(edge.from)!.push(edge);
  }
  const start = stops[0];
  const repeated = stops.findIndex((stop, i) => stop === stops[i + 1]);
  if (repeated >= 0)
    throw failed(repeated + 1, "Choose different points along the path.");
  // Each leg must be simple, but later legs can retrace earlier ones.
  const pending = [
    { node: start, path: [] as Edge[], cost: 0, leg: 1, offset: 0 },
  ];
  function describe(path: Edge[], cost: number) {
    let dismountMetres = 0;
    const segments = path.map((edge) => {
      const details = attributes(graph, edge);
      if (edge.dismount) {
        details.dismount = true;
        dismountMetres += edge.metres;
      }
      return {
        metres: edge.metres,
        original: edge.original,
        attributes: details,
      };
    });
    let metres = 0;
    const stopMetres = [0];
    for (const edge of path) {
      metres += edge.metres;
      if (edge.to === stops[stopMetres.length]) stopMetres.push(metres);
    }
    return {
      stopMetres,
      stops: stops.map((id) => nodes[id]),
      geometry: [nodes[start], ...path.map((edge) => nodes[edge.to])],
      metres,
      score: cost,
      segments,
      omitted: Object.keys(weights).filter(
        (key) =>
          weights[key] !== 0 &&
          !(key === "dismount" && compact && mode === "cycling") &&
          !Object.hasOwn(segments[0].attributes, key),
      ),
      minutes: Math.ceil(
        mode === "walking"
          ? metres / 80
          : (metres - dismountMetres) / 250 + dismountMetres / 80,
      ),
      version: graph.version,
      warning: graph.warning,
    };
  }
  const routes: ReturnType<typeof describe>[] = [];
  const accepted: Map<string, number>[] = [];
  function segmentKey(from: string, to: string) {
    return JSON.stringify(from < to ? [from, to] : [to, from]);
  }
  let limit = Infinity;
  function consider(path: Edge[], cost: number) {
    if (!routes.length) limit = cost + (cost * tolerance) / 100;
    const candidate = describe(path, cost);
    const duplicate = accepted.some((other, i) => {
      let shared = 0;
      for (const { from, to, metres } of path) {
        const match = other.get(segmentKey(from, to));
        if (match !== undefined) shared += Math.min(metres, match);
      }
      return shared >= 0.8 * Math.min(candidate.metres, routes[i].metres);
    });
    if (duplicate) return;
    const lengths = new Map<string, number>();
    for (const { from, to, metres } of path) {
      const key = segmentKey(from, to);
      if (!lengths.has(key)) lengths.set(key, metres);
    }
    accepted.push(lengths);
    routes.push(candidate);
  }
  if (compact) {
    const rates = [undefined, true].map((pcn) =>
      score(
        graph,
        {
          from: "",
          to: "",
          metres: 1,
          modes: [mode],
          attributes: pcn ? { pcn } : undefined,
        },
        weights,
      ),
    );
    // Compact flags index PCN first, then dismount. At full preference,
    // pushing costs as much as riding for the same duration.
    const strength =
      mode === "cycling" && Number.isFinite(weights.dismount)
        ? Math.max(0, Math.min(1, -weights.dismount))
        : 0;
    const pushing = 1 + strength * (250 / 80 - 1);
    const legacyRates = [...rates, ...rates.map((rate) => rate * pushing)];
    const kinds = graph.compact!.pathTypes;
    const allRates = penalties
      ? rateTable(kinds, mode, penalties)
      : kinds
        ? kinds.flatMap(() => legacyRates)
        : legacyRates;
    for (const { path, cost } of compact.candidates(allRates)) {
      if (cost > limit || routes.length === 3) break;
      consider(path, cost);
    }
    return routes;
  }
  function dijkstraRoutes() {
    const costs = new Map(
      edges.map((edge) => [edge, score(graph, edge, weights)]),
    );
    const used = new Set<Edge>();
    // The first pass is exact. Penalize its segments only during candidate
    // discovery, then apply the original score, tolerance and overlap rules.
    const candidates = [];
    for (const factor of [1, 1.5, 2, 4]) {
      const path: Edge[] = [];
      for (let leg = 1; leg < stops.length; leg++) {
        const part = shortestLeg(
          outgoing,
          stops[leg - 1],
          stops[leg],
          (e) => costs.get(e)! * (used.has(e) ? factor : 1),
        );
        if (!part) throw failed(leg, "No connected path for this travel mode.");
        path.push(...part);
      }
      const cost = path.reduce((sum, e) => sum + costs.get(e)!, 0);
      if (factor === 1) {
        consider(path, cost);
        for (const e of path) used.add(e);
      } else if (cost <= limit) candidates.push({ path, cost });
    }
    for (const candidate of candidates.sort((a, b) => a.cost - b.cost)) {
      consider(candidate.path, candidate.cost);
      if (routes.length === 3) break;
    }
    return routes;
  }
  if (edges.length > 1024) return dijkstraRoutes();
  let furthestLeg = 1;
  while (pending.length) {
    // Repeated trips across the same fork can double candidates on each leg.
    if (pending.length > 128) {
      if (stops.length === 2) {
        // A single leg can branch heavily even on a small graph.
        routes.length = accepted.length = 0;
        return dijkstraRoutes();
      }
      throw new Error("Too many route combinations. Try fewer waypoints.");
    }
    pending.sort((a, b) => a.cost - b.cost);
    const { node, path, cost, leg, offset } = pending.shift()!;
    furthestLeg = Math.max(leg, furthestLeg);
    if (cost > limit) break;
    if (node === stops[leg]) {
      if (leg < stops.length - 1) {
        pending.push({ node, path, cost, leg: leg + 1, offset: path.length });
        continue;
      }
      consider(path, cost);
      if (routes.length === 3) break;
      continue;
    }
    for (const edge of outgoing.get(node) ?? []) {
      if (
        edge.to === node ||
        path.some((e, index) => index >= offset && e.from === edge.to)
      )
        continue;
      pending.push({
        leg,
        offset,
        node: edge.to,
        path: [...path, edge],
        cost: cost + score(graph, edge, weights),
      });
    }
  }
  if (!routes.length)
    throw failed(furthestLeg, "No connected path for this travel mode.");
  return routes;
}

export function solve(graph: Graph, request: Request) {
  return alternatives(graph, request)[0];
}
