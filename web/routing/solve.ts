import { rateTable, type Penalties } from "./penalties";
import { legMessage } from "./unreachable";
import { compactNetwork } from "./compact";
import type { Graph, Mode } from "./graph";

type Point = [number, number];
export interface Request {
  mode: Mode;
  penalties: Penalties;
  tolerance?: number;
  origin: Point;
  waypoints?: Point[];
  destination: Point;
}
export type Edge = {
  from: string;
  to: string;
  metres: number;
  original: [string, string];
  name?: string;
  junction: boolean;
  pcn: boolean;
  dismount: boolean;
};

// Local tangent plane approximation across Singapore.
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

function search(
  graph: Graph,
  {
    mode,
    origin,
    waypoints = [],
    destination,
    penalties,
    tolerance = 0,
  }: Request,
  compare: boolean,
) {
  const nodes: Record<string, Point> = {};
  function failed(leg: number, message: string) {
    return new Error(legMessage(waypoints.length + 1, leg, message));
  }
  const inputs = [origin, ...waypoints, destination];
  const { stops, candidates } = compactNetwork(
    graph.compact,
    mode,
    inputs,
    nodes,
    project,
    failed,
  );
  const start = stops[0];
  const repeated = stops.findIndex((stop, i) => stop === stops[i + 1]);
  if (repeated >= 0)
    throw failed(repeated + 1, "Choose different points along the path.");
  function describe(path: Edge[], cost: number) {
    let dismountMetres = 0;
    const segments = path.map((edge) => {
      const details: Record<string, boolean | null> = {
        pcn: edge.pcn ? true : null,
      };
      if (edge.dismount) {
        details.dismount = true;
        dismountMetres += edge.metres;
      }
      return {
        metres: edge.metres,
        original: edge.original,
        name: edge.name,
        junction: edge.junction,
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
  const rates = rateTable(graph.compact.pathTypes, mode, penalties);
  for (const { path, cost } of candidates(rates, compare)) {
    if (cost > limit || routes.length === 3) break;
    consider(path, cost);
  }
  return routes;
}

export function alternatives(graph: Graph, request: Request) {
  return search(graph, request, true);
}

export function solve(graph: Graph, request: Request) {
  return search(graph, request, false)[0];
}
