import { test, expect } from "bun:test";
import { decodeGraph } from "./graph";

test("reject damaged downloads before use", async () => {
  await expect(decodeGraph(JSON.stringify({version:"bad",payload:"{}"}))).rejects.toThrow("integrity");
});

test.skipIf(!process.env.TEST_ROUTING_GRAPH)("client and server agree on reviewed publication", async () => {
  const { handlers } = await import("../handlers");
  const { serverGraph } = await import("./handler");
  const handler = handlers.find(h => h.id === "graph")!;
  const response = await handler.get(new URLSearchParams());
  expect(response.status).toBe(200);
  const raw = await response.text();
  const client = await decodeGraph(raw);
  expect(client).toEqual(await serverGraph());
  expect(client.nodes["15200:9"][0]).toBeCloseTo(103.822176, 6);
  expect(client.edges.length).toBe(18);
  expect(client.source.attribution).toBe("NParks Tracks");
  console.log(client.version, raw.length);
});
