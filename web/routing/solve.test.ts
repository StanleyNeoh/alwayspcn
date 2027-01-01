import { expect, test } from "bun:test";
import { neutral, sampleGraph } from "./fixture";
import { alternatives, type Request } from "./solve";
import { directionsRequest } from "./stops";

const request: Request = directionsRequest(
  [
    [103, 1],
    [103.01, 1],
  ],
  "cycling",
  neutral,
)!;

test("alternatives apply the cost limit, including the exact boundary", () => {
  const graph = sampleGraph(
    [
      0, 1, 100, 15, 1, 0, 2, 60, 15, 2, 2, 1, 60, 15, 2, 0, 3, 60, 15, 3, 3, 1,
      61, 15, 3,
    ],
    [103, 1, 103.01, 1, 103.005, 1.001, 103.005, 0.999],
  );
  expect(alternatives(graph, request).map((r) => r.score)).toEqual([100, 120]);
  expect(
    alternatives(graph, { ...request, tolerance: 21 }).map((r) => r.score),
  ).toEqual([100, 120, 121]);
});

test("a shared approach can lead to a third distinct route within 20%", () => {
  // The 108 m route shares its start with the 100 m route and its end
  // with a 123 m detour. A steep initial penalty skips it entirely.
  const graph = sampleGraph(
    [
      [0, 1, 40, 15, 1],
      [1, 3, 60, 15, 2],
      [1, 2, 4, 15, 3],
      [2, 3, 64, 15, 4],
      [0, 2, 59, 15, 5],
      [0, 3, 118, 15, 6],
    ].flat(),
    [103, 1, 103.004, 1.001, 103.005, 1.001, 103.01, 1],
  );
  expect(alternatives(graph, request).map((r) => r.score)).toEqual([
    100, 108, 118,
  ]);
});

test("overlapping detours are suppressed and approach distances stay out of the route", () => {
  const graph = sampleGraph(
    [0, 2, 85, 15, 1, 2, 1, 15, 15, 2, 2, 3, 8, 15, 3, 3, 1, 8, 15, 3],
    [103, 1, 103.01, 1, 103.0085, 1, 103.009, 1.001],
  );
  const routes = alternatives(graph, { ...request, origin: [103, 1.001] });
  expect(routes).toHaveLength(1);
  expect(routes[0].metres).toBe(100);
  expect(routes[0].geometry[0]).toEqual([103, 1]);
});

test("a retraced leg can revisit the same edge in either direction", () => {
  const graph = sampleGraph([0, 1, 1000, 15, 1], [103, 1, 103.01, 1]);
  const trip = {
    ...request,
    waypoints: [
      [103.008, 1],
      [103.002, 1],
    ],
  } as Request;
  const [route] = alternatives(graph, trip);
  expect(route.stopMetres.map(Math.round)).toEqual([0, 800, 1400, 2200]);
  expect(route.stops).toEqual([
    trip.origin,
    ...trip.waypoints!,
    trip.destination,
  ]);
});
