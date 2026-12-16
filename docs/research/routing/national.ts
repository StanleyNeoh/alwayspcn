import assert from "node:assert/strict";
import { decodeGraph, type Mode } from "../../../web/routing/graph";
import { solve } from "../../../web/routing/solve";

interface Probe {
  name: string;
  mode: Mode;
  start: number;
  end: number;
  pcn: number;
  expected: number;
}

const graph = await decodeGraph(await Bun.file(Bun.argv[2]).text());
assert(graph.compact);
const { xy } = graph.compact;
const point = (i: number): [number, number] => [xy[2 * i], xy[2 * i + 1]];
const probes: Probe[] = await Bun.stdin.json();
console.log(graph.version);
console.log("trip mode start end pcn scipy_score solve_score solve_m");
for (const { name, mode, start, end, pcn, expected } of probes) {
  const origin = point(start);
  const destination = point(end);
  const route = solve(graph, { mode, origin, destination, weights: { pcn } });
  console.log(name, mode, start, end, pcn, expected.toFixed(4), route.score.toFixed(4), route.metres.toFixed(3));
  assert.deepEqual(route.stops, [origin, destination]);
  assert(Math.abs(route.score - expected) < 0.001);
  if (!pcn) assert(Math.abs(route.metres - expected) < 0.001);
}
