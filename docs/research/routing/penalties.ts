// From the repository root, run bun docs/research/routing/penalties.ts.
// Use in-process handlers with public landmarks. No trips go over the network.
import "../../../web/defaults";
import { strict as assert } from "node:assert";
import { placeSearch } from "../../../web/mapping/search";
import { coverage } from "../../../web/routing/coverage";
import { routingHandler, serverGraph } from "../../../web/routing/handler";
import {
  classifiedNetwork,
  defaultPenalties,
  pathTypes,
} from "../../../web/routing/penalties";
import { alternatives } from "../../../web/routing/solve";
import { directionsRequest } from "../../../web/routing/stops";

const graph = await serverGraph();
assert(classifiedNetwork(graph), "Choose the current Singapore publication");
const search = placeSearch();
const handler = routingHandler(async () => graph);
const profiles = [
  defaultPenalties,
  ...pathTypes.map((key) => ({
    ...defaultPenalties,
    [key]: key === "pcn" || key === "cycling_path" ? 5 : 0.1,
  })),
];
const pairs = [
  ["Gardens by the Bay", "East Coast Park"],
  ["Bishan–Ang Mo Kio Park", "Punggol Waterway Park"],
  ["Pasir Ris Park", "Marina Barrage"],
];
console.log("Graph", graph.version);
let cases = 0;
for (const pair of pairs) {
  const pins = pair.map((label) => {
    const match = search(label).find((p) => p.name === label);
    assert(match, "Missing landmark " + label);
    return match.center;
  });
  console.log(pair.join(" → "));
  for (const mode of ["cycling", "walking"] as const) {
    for (const [i, profile] of profiles.entries()) {
      const request = directionsRequest(pins, mode, profile)!;
      const local = alternatives(graph, request);
      const response = await handler.post(
        new Request("http://localhost/api/graph", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...request, serverConsent: true }),
        }),
      );
      assert.equal(response.status, 200);
      const { routes } = await response.json();
      // Compare exactly what would go over the wire, including all geometry.
      assert(
        JSON.stringify(routes) === JSON.stringify(local),
        "Route mismatch",
      );
      const [best] = local;
      console.log(
        mode,
        pathTypes[i - 1] ?? "default",
        Math.round(best.metres),
        "m",
        best.minutes,
        "min",
        coverage(best).label,
      );
      cases++;
    }
  }
}
console.log(cases, "matching local and server calculations");
