import { test, expect } from "bun:test";
import { solve } from "./solve";
import type { Graph } from "./graph";
const graph: Graph = {
  schema: "routing.v1",
  version: "test",
  warning: "Limited coverage",
  expires: "2099-01-01",
  source: {
    attribution: "Test",
    sourceUrl: "",
    licence: "",
    licenceUrl: "",
    accessed: "",
    version: "",
  },
  nodes: { a: [103, 1], b: [103.001, 1], c: [103.002, 1], d: [103.001, 1.003] },
  edges: [
    { from: "a", to: "b", metres: 110, modes: ["walking", "cycling"] },
    { from: "b", to: "c", metres: 110, modes: ["walking"] },
    { from: "b", to: "d", metres: 340, modes: ["walking", "cycling"] },
    { from: "d", to: "c", metres: 350, modes: ["walking", "cycling"] },
  ],
};
test("shortest directed path starts midway along a segment and respects mode", () => {
  const request = {
    origin: [103.0005, 1.00001] as [number, number],
    destination: graph.nodes.c,
  };
  const walk = solve(graph, { ...request, mode: "walking" });
  expect(walk.metres).toBeCloseTo(165);
  expect(walk.geometry).toEqual([[103.0005, 1], graph.nodes.b, graph.nodes.c]);
  expect(solve(graph, { ...request, mode: "cycling" }).metres).toBeCloseTo(745);
});
test("rejects distant, reverse, coincident and disconnected endpoints", () => {
  const plan = (origin: [number, number], destination: [number, number]) =>
    solve(graph, { origin, destination, mode: "walking" });
  expect(() => plan([103, 1.01], graph.nodes.c)).toThrow("30 m");
  expect(() => plan([103.0007, 1], [103.0004, 1])).toThrow("connected");
  expect(() => plan(graph.nodes.a, graph.nodes.a)).toThrow("different");
  const isolated: Graph = {
    ...graph,
    edges: graph.edges.slice(0, 1).concat(graph.edges[3]),
  };
  expect(() =>
    solve(isolated, {
      mode: "walking",
      origin: graph.nodes.a,
      destination: graph.nodes.c,
    }),
  ).toThrow("connected");
  expect(plan([103.0002, 1], [103.0007, 1]).metres).toBeCloseTo(55);
});
