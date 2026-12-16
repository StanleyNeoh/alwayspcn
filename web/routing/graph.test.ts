import { test, expect } from "bun:test";
import { decodeGraph } from "./graph";
import { guidance } from "./guidance";
import { solve } from "./solve";

test("reject damaged downloads before use", async () => {
  await expect(
    decodeGraph(JSON.stringify({ version: "bad", payload: "{}" })),
  ).rejects.toThrow("integrity");
});

test.skipIf(!process.env.TEST_ROUTING_GRAPH)(
  "client and server agree on reviewed publication",
  async () => {
    const { handlers } = await import("../handlers");
    const { serverGraph } = await import("./handler");
    const handler = handlers.find((h) => h.id === "graph")!;
    const response = await handler.get(new URLSearchParams());
    expect(response.status).toBe(200);
    const raw = await response.text();
    const client = await decodeGraph(raw);
    expect(client).toEqual(await serverGraph());
    expect(client.nodes["15200:9"][0]).toBeCloseTo(103.822176, 6);
    expect(
      client.edges.filter((e) => e.from.startsWith("15200:")),
    ).toHaveLength(18);
    expect(client.source.attribution).toBe("NParks Tracks");
    // The 23 cm backtrack at vertices 13–14 is below GPS resolution.
    for (const [from, to] of [
      [9, 18],
      [18, 9],
    ]) {
      const route = solve(client, {
        origin: client.nodes[`15200:${from}`],
        destination: client.nodes[`15200:${to}`],
        mode: "cycling",
        weights: {},
      });
      expect(
        guidance(route)({ status: "tracking", metres: 0 })?.instruction,
      ).toBe("Destination in 656 m");
    }
    console.log(client.version, raw.length);
  },
);

test.skipIf(!process.env.TEST_NORTHEAST)(
  "published northeast examples support both modes, with no inferred links",
  async () => {
    const { serverGraph } = await import("./handler");
    const { examples } = await import("./examples");
    const graph = await serverGraph();
    expect(graph.edges).toHaveLength(1152);
    const lengths = [656, 1340, 353, 73, 748, 378, 815, 65];
    for (const mode of ["walking", "cycling"] as const) {
      for (const [
        i,
        {
          points: [origin, destination],
        },
      ] of examples.entries()) {
        expect(
          Math.round(solve(graph, { origin, destination, mode }).metres),
        ).toBe(lengths[i]);
        expect(
          Math.round(
            solve(graph, { origin: destination, destination: origin, mode })
              .metres,
          ),
        ).toBe(lengths[i]);
      }
      expect(() =>
        solve(graph, {
          origin: examples[1].points[0],
          destination: examples[2].points[0],
          mode,
        }),
      ).toThrow("No connected path");
      const [origin, destination] = examples.at(-1)!.points;
      const preferred = solve(graph, {
        origin,
        destination,
        mode,
        weights: { pcn: 1 },
      });
      expect(preferred.metres).toBeCloseTo(91.62, 1);
      expect(preferred.score).toBeCloseTo(53.9, 1);
    }
  },
);
