import { expect, test } from "bun:test";
import { decodeGraph } from "./graph";
import { alternatives, solve } from "./solve";

const version = process.env.ALWAYSPCN_PUBLIC_GRAPH;
const northeast = !!version && process.env.ALWAYSPCN_PUBLIC_AREA !== "singapore";
const published = () =>
  Bun.file(process.env.APCN_GRAPH_DIRECTORY + "/" + version + ".json")
    .text()
    .then((raw) => decodeGraph(raw));

test.skipIf(!northeast)(
  "shared network agrees with independent shortest and connector-weighted paths",
  async () => {
    const graph = await published();
    for (const mode of ["walking", "cycling"] as const) {
      const trip = {
        origin: graph.nodes["1913644298"],
        destination: graph.nodes["1754669774"],
        mode,
      };
      expect(solve(graph, trip).metres).toBeCloseTo(9764.59, 1);
      const via = solve(graph, {
        ...trip,
        waypoints: [graph.nodes["8332712262"]],
      });
      expect(via.metres).toBeCloseTo(10884.588, 1);
      expect(via.stops).toEqual([
        trip.origin,
        graph.nodes["8332712262"],
        trip.destination,
      ]);
      const coast = {
        origin: graph.nodes["5286793647"],
        destination: graph.nodes["1754687694@1"],
        mode,
      };
      expect(solve(graph, coast).metres).toBeCloseTo(1741.34, 1);
      const routes = alternatives(graph, {
        ...coast,
        weights: { pcn: 1 },
        tolerance: 50,
      });
      expect(routes[0].metres).toBeCloseTo(2050.53, 1);
      expect(routes[0].score).toBeCloseTo(1041.16, 1);
      expect(routes[1].metres).toBeCloseTo(1741.34, 1);
    }
  },
);

test.skipIf(!northeast)(
  "trial API exposes the complete licensed graph and the same route on explicit opt-in",
  async () => {
    const { graphHandler } = await import("./handler");
    const file = await graphHandler.get(
      new URLSearchParams({ version: version! }),
    );
    expect(file.status).toBe(200);
    const graph = await decodeGraph(await file.text());
    expect(graph.version).toBe(version!);
    expect(graph.source.attribution).toContain("OpenStreetMap contributors");
    expect(
      (await graphHandler.get(new URLSearchParams({ version: "../unknown" })))
        .status,
    ).toBe(404);
    const response = await graphHandler.post!(
      new Request("https://example.org/api/graph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: graph.nodes["1913644298"],
          destination: graph.nodes["1754669774"],
          mode: "cycling",
          serverConsent: true,
        }),
      }),
    );
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.graph.version).toBe(version);
    expect(result.graph.source.licence).toBe("ODbL 1.0");
    expect(result.routes[0].metres).toBeCloseTo(9764.59, 1);
  },
);

test.skipIf(!northeast)(
  "only the reviewed riverbank build offers a continuous west Sengkang example",
  async () => {
    const { connectedExamples } = await import("./connected");
    const graph = await published();
    const example = connectedExamples(graph.version).find(
      (item) => item.name === "West Sengkang to Punggol",
    );
    if (!graph.nodes["1754672451"]) {
      expect(example).toBeUndefined();
      return;
    }
    expect(example?.points).toEqual([
      graph.nodes["8204278386"],
      graph.nodes["1754669774"],
    ]);
    const [origin, destination] = example!.points;
    for (const mode of ["walking", "cycling"] as const) {
      const route = solve(graph, { origin, destination, mode });
      expect(route.geometry).toContainEqual(graph.nodes["1754672451"]);
      expect(route.metres).toBeCloseTo(5141.447, 3);
      const pcn = route.segments.filter((s) => s.attributes.pcn);
      expect(pcn.reduce((m, s) => m + s.metres, 0)).toBeCloseTo(3600.837, 3);
    }
  },
);
