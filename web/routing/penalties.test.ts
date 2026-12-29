import { expect, test } from "bun:test";
import {
  defaultPenalties,
  isPenalties,
  pathTypes,
  restorePenalties,
} from "./penalties";
import { alternatives, solve } from "./solve";
import { routingHandler } from "./handler";
import type { Graph } from "./graph";
import { directionsRequest } from "./stops";

const classes = [
  "road_local",
  "cycling_path",
  "footpath",
  "road_secondary",
  "road_major",
];
function sample(flags: number): Graph {
  return {
    schema: "routing.v1",
    version: "fixture",
    expires: "2099-01-01",
    warning: "",
    source: {
      id: "singapore",
      attribution: "test",
      sourceUrl: "",
      licence: "ODbL",
      licenceUrl: "",
      accessed: "",
      version: "",
    },
    attributes: { schema: "pcn.v1", pcn: null },
    nodes: {},
    edges: [],
    compact: {
      xy: [103.8, 1.31, 103.81, 1.31],
      links: [0, 1, 1100, flags, 5],
      pathTypes: classes,
    },
  };
}
const trip = directionsRequest(
  [
    [103.802, 1.31],
    [103.808, 1.31],
  ],
  "cycling",
  defaultPenalties,
)!;

test("penalties charge only the chosen segment class and never change length or time", () => {
  for (const kind of pathTypes) {
    const flags = kind === "pcn" ? 31 : 15 | (classes.indexOf(kind) << 6);
    const graph = sample(flags);
    const base = solve(graph, trip);
    expect(base.score).toBeCloseTo(660 * defaultPenalties[kind]);
    for (const key of pathTypes) {
      const route = solve(graph, {
        ...trip,
        penalties: { ...defaultPenalties, [key]: 4.9 },
      });
      expect(route.score).toBeCloseTo(key === kind ? 660 * 4.9 : base.score);
      expect(route.metres).toBeCloseTo(660);
      expect(route.minutes).toBe(base.minutes);
    }
  }
});

test("walk-bike sections retain their PCN evidence but incur only the footpath rate when cycling", () => {
  const graph = sample((2 << 6) | 63);
  const ride = solve(graph, trip);
  expect(ride.segments[0].attributes).toMatchObject({
    pcn: true,
    dismount: true,
  });
  expect(ride.minutes).toBe(9);
  expect(ride.score).toBeCloseTo(660 * 3);
  expect(solve(graph, { ...trip, mode: "walking" }).score).toBeCloseTo(
    660 * 0.5,
  );
  expect(() =>
    solve(sample((4 << 6) | 3), {
      ...trip,
      penalties: { ...defaultPenalties, road_major: 0.1 },
    }),
  ).toThrow("250 m");
  // A historical client can still submit signed preferences to a new graph.
  expect(
    solve(graph, { ...trip, penalties: undefined, weights: { pcn: 1 } }).score,
  ).toBeCloseTo(330);
  expect(() => solve(sample(15 | (7 << 6)), trip)).toThrow("path type");
});

test("restore only supported, bounded multipliers and keep waypoints in their original order", () => {
  const restored = restorePenalties({
    road_local: 1.65,
    pcn: 0,
    future_network: 0.75,
    road_bridge: 3,
    cycling_path: 1.02,
  });
  expect(restored).toEqual({ ...defaultPenalties, road_local: 1.65 });
  for (const v of [-1, 0, 0.09, 0.145, 5.01, NaN, Infinity, null, "2"]) {
    expect(isPenalties({ ...defaultPenalties, road_major: v })).toBeFalse();
  }
  expect(isPenalties({ ...defaultPenalties, extra: 1 })).toBeFalse();
  expect(
    isPenalties({ ...defaultPenalties, pcn: 0.1, road_major: 5 }),
  ).toBeTrue();
  expect(
    directionsRequest(
      [trip.origin, undefined, trip.destination],
      "cycling",
      restored,
    ),
  ).toBeUndefined();
  const request = directionsRequest(
    [trip.origin, [103.805, 1.31], trip.destination],
    "walking",
    restored,
  )!;
  restored.pcn = 2;
  expect(request.waypoints).toEqual([[103.805, 1.31]]);
  expect(request.penalties?.pcn).toBe(0.5);
});

test("the consent-gated server and local solver agree on every penalty and reject mixed or malformed requests", async () => {
  const graph = sample(15 | (3 << 6));
  const handler = routingHandler(async () => graph);
  function post(input: object) {
    return handler.post(
      new Request("https://example.org/api/graph", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      }),
    );
  }
  for (const key of pathTypes) {
    const request = {
      ...trip,
      penalties: { ...defaultPenalties, [key]: 1.25 },
      serverConsent: true,
    };
    const response = await post(request);
    expect(response.status).toBe(200);
    expect((await response.json()).routes).toEqual(
      alternatives(graph, request),
    );
  }
  expect((await post(trip)).status).toBe(403);
  for (const input of [
    { ...trip, weights: { pcn: 1 } },
    { ...trip, penalties: { pcn: 0.5 } },
    { ...trip, penalties: { ...defaultPenalties, road_major: -1 } },
    { ...trip, penalties: null },
  ])
    expect((await post({ ...input, serverConsent: true })).status).toBe(400);
});
