import assert from "node:assert/strict";
import { decodeGraph, type Mode } from "../../../web/routing/graph";
import type { Penalties } from "../../../web/routing/penalties";
import { solve } from "../../../web/routing/solve";

interface Probe {
  name: string;
  mode: Mode;
  start: number;
  end: number;
  variant: string;
  penalties: Penalties;
  expected: number;
}

const graph = await decodeGraph(await Bun.file(Bun.argv[2]).text());
const { xy } = graph.compact;
const point = (i: number): [number, number] => [xy[2 * i], xy[2 * i + 1]];
const probes: Probe[] = await Bun.stdin.json();
console.log(graph.version);
console.log("trip mode start end variant scipy_score solve_score solve_m");
for (const { name, mode, start, end, variant, penalties, expected } of probes) {
  const origin = point(start);
  const destination = point(end);
  const route = solve(graph, {
    mode,
    origin,
    destination,
    penalties,
  });
  console.log(
    name,
    mode,
    start,
    end,
    variant,
    expected.toFixed(4),
    route.score.toFixed(4),
    route.metres.toFixed(3),
  );
  assert.deepEqual(route.stops, [origin, destination]);
  assert(Math.abs(route.score - expected) < 0.001);
  if (variant === "distance") assert(Math.abs(route.metres - expected) < 0.001);
}
