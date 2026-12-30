import { test, expect } from "bun:test";
import { decodeGraph } from "./graph";
import { envelope, sampleGraph } from "./fixture";

test("verify current classified Singapore graphs before using them", async () => {
  const graph = sampleGraph();
  const release = envelope(graph);
  const read = (value: object) => decodeGraph(JSON.stringify(value));
  expect((await read(release)).version).toBe(release.version);
  await expect(read({ ...release, version: "bad" })).rejects.toThrow(
    "integrity",
  );
  for (const change of [
    { schema: "invalid" },
    { expires: "2000-01-01" },
    { source: { ...graph.source, id: "trial" } },
    { source: { ...graph.source, licence: "" } },
    { compact: undefined, nodes: {}, edges: [] },
    { compact: { ...graph.compact, pathTypes: undefined } },
    { compact: { ...graph.compact, pathTypes: ["road_local"] } },
    { compact: { ...graph.compact, links: [1] } },
    { compact: { ...graph.compact, xy: [] } },
  ])
    await expect(read(envelope({ ...graph, ...change }))).rejects.toThrow(
      "Singapore graph",
    );
});
