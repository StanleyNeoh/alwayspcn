import type { Graph } from "./graph";
type Edge = Graph["edges"][number];
export type Weights = Readonly<Record<string, number>>;

export function attributes(graph: Graph, edge: Edge) {
  const result: Record<string, boolean | null> = {};
  const defaults = graph.attributes;
  if (defaults) {
    for (const key of ["pcn", "shelter"] as const) {
      if (defaults[key] === undefined) continue;
      const value =
        edge.attributes?.[key] === undefined
          ? defaults[key]
          : edge.attributes[key];
      result[key] = typeof value === "boolean" ? value : null;
    }
  }
  return result;
}

export function score(graph: Graph, edge: Edge, weights: Weights) {
  let preference = 0;
  for (const [key, value] of Object.entries(attributes(graph, edge))) {
    if (value && Number.isFinite(weights[key]))
      preference += Math.max(-1, Math.min(1, weights[key]));
  }
  return edge.metres * (1 - Math.max(-1.5, Math.min(1.5, preference)) / 2);
}
