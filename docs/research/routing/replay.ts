import assert from "node:assert/strict";
import { solve } from "../../../web/routing/solve";
import type { Graph, Mode } from "../../../web/routing/graph";

interface Probe {
  rank: number;
  mode: Mode;
  start: string;
  end: string;
  neutral: number;
  preferred: number;
}

const probes: Probe[] = await Bun.stdin.json();
const directory = Bun.argv[2];
async function load(rank: number): Promise<Graph> {
  return Bun.file(`${directory}/${rank}.json`).json();
}

let failures = 0;
console.log("rank mode start end pcn networkx_score solve_score solve_m");
for (const { rank, mode, start, end, neutral, preferred } of probes) {
  const graph = await load(rank);
  const request = {
    mode,
    origin: graph.nodes[start],
    destination: graph.nodes[end],
  };
  for (const pcn of [0, 1]) {
    const expected = pcn ? preferred : neutral;
    const label = [rank, mode, start, end, pcn, expected.toFixed(3)].join(" ");
    try {
      const route = solve(graph, { ...request, weights: { pcn } });
      assert(Math.abs(route.score - expected) < 0.001, `score ${route.score}`);
      if (!pcn) assert(Math.abs(route.metres - neutral) < 0.001, `distance ${route.metres}`);
      console.log(label, route.score.toFixed(3), route.metres.toFixed(3));
    } catch (error) {
      failures++;
      console.log(label, "FAILED", error instanceof Error ? error.message : error);
    }
  }
}

// Both endpoints must be on eligible edges. A failed snap cannot pass this test.
const first = await load(1);
const second = await load(2);
assert(!Object.keys(second.nodes).some(id => Object.hasOwn(first.nodes, id)));
const combined = {
  ...first,
  nodes: { ...first.nodes, ...second.nodes },
  edges: [...first.edges, ...second.edges],
};
for (const mode of ["walking", "cycling"] as const) {
  const origin = first.nodes[probes.find(p => p.rank === 1 && p.mode === mode)!.start];
  const destination = second.nodes[probes.find(p => p.rank === 2 && p.mode === mode)!.end];
  for (const pcn of [0, 1]) {
    assert.throws(
      () => solve(combined, { mode, origin, destination, weights: { pcn } }),
      /No connected path for this travel mode/,
    );
    console.log("disconnected", mode, pcn);
  }
}

if (failures) process.exitCode = 1;
