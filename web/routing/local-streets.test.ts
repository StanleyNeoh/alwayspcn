import { expect, test } from "bun:test";
import { sampleGraph } from "./fixture";
import { localStreets } from "./local-streets";

test("the local map joins named street fragments, retaining crossings with both ends outside", () => {
  const { compact } = sampleGraph(
    [
      0, 1, 100, 15, 10, 1, 2, 100, 15, 10, 2, 3, 100, 15, 10, 0, 2, 200, 31,
      12, 3, 4, 100, 15, 10,
    ],
    [103, 1, 103.001, 1, 103.002, 1, 103.003, 1, 103.004, 1],
  );
  compact.names = { 10: "Test Road" };
  const view = localStreets(compact, [103.0005, 0.99, 103.0015, 1.01], 17);
  expect(view.features).toHaveLength(2);
  expect(view.features[0]).toMatchObject({
    geometry: {
      coordinates: [
        [103, 1],
        [103.001, 1],
        [103.002, 1],
      ],
    },
    properties: { kind: "road_local", name: "Test Road" },
  });
  expect(view.features[1].properties.kind).toBe("pcn");
});

test("overview limits detail even on an unusually wide display, and handles unnamed old graphs", () => {
  const { compact } = sampleGraph([
    0, 1, 100, 15, 1, 0, 1, 100, 31, 2, 0, 1, 100, 271, 3,
  ]);
  const overview = localStreets(compact, [102, 0, 104, 2], 13);
  expect(overview.features.map((f) => f.properties.kind)).toEqual([
    "pcn",
    "road_major",
  ]);
  expect(overview.features[1].properties.name).toBeUndefined();
});
