import { test, expect } from "bun:test";
import { alternatives, solve, type Request } from "./solve";
import { sampleGraph, neutral, classes } from "./fixture";

const graph = sampleGraph([0, 1, 1100, 7, 100], [103, 1, 103.01, 1]);
const trip: Request = {
  origin: [103.002, 1.002],
  destination: [103.008, 1],
  mode: "cycling",
  penalties: neutral,
};

test("navigation identifies the outgoing way and mode-eligible junctions after snapping", () => {
  const network = sampleGraph(
    [0, 1, 110, 15, 100, 1, 2, 110, 15, 101, 1, 3, 110, 3, 102],
    [103, 1, 103.001, 1, 103.001, 1.001, 103.002, 1],
  );
  network.compact.names = { 100: "Start Street", 101: "Second Road" };
  const inputs = {
    ...trip,
    origin: [103.0005, 1],
    destination: [103.001, 1.0005],
  } satisfies Request;
  const ride = solve(network, inputs);
  expect(ride.segments.map((part) => part.name)).toEqual([
    "Start Street",
    "Second Road",
  ]);
  expect(ride.segments[1].junction).toBe(false);
  const walk = solve(network, { ...inputs, mode: "walking" });
  expect(walk.segments[1].junction).toBe(true);
});

test("compact links snap to the path, omitting the approach from distance and geometry", () => {
  const route = solve(graph, trip);
  expect(route.metres).toBeCloseTo(660);
  expect(route.stops).toEqual([[103.002, 1], trip.destination]);
  expect(route.geometry).toEqual(route.stops);
  expect(route.segments[0].attributes.pcn).toBeNull();
});

test("compact alternatives discover three independent corridors even in a large network", () => {
  const network = {
    ...graph,
    compact: {
      pathTypes: classes,
      xy: [
        103, 1, 103.01, 1, 103.005, 1.001, 103.005, 0.999, 103.1, 1, 103.2, 1,
      ],
      links: [
        0,
        1,
        1100,
        15,
        1,
        0,
        2,
        580,
        31,
        2,
        2,
        1,
        580,
        31,
        2,
        0,
        3,
        590,
        15,
        3,
        3,
        1,
        590,
        15,
        3,
        ...Array(1000).fill([4, 5, 11000, 15, 4]).flat(),
      ],
    },
  };
  const request: Request = {
    ...trip,
    origin: [103, 1],
    destination: [103.01, 1],
    tolerance: 10,
  };
  expect(alternatives(network, request).map((r) => r.score)).toEqual([
    1100, 1160, 1180,
  ]);
  expect(
    solve(network, { ...request, penalties: { ...neutral, pcn: 0.5 } }).score,
  ).toBe(580);
  expect(
    alternatives(network, {
      ...request,
      penalties: { ...neutral, pcn: 2 },
    }).map((r) => r.score),
  ).toEqual([1100, 1180]);
});

test("waypoints can double back only on links open in that direction", () => {
  const returning: Request = { ...trip, waypoints: [[103.009, 1]] };
  expect(() => solve(graph, returning)).toThrow("Leg 2");
  const route = solve(graph, { ...returning, mode: "walking" });
  expect(route.stopMetres[1]).toBeCloseTo(770);
  expect(route.stopMetres[2]).toBeCloseTo(880);
  expect(route.segments.at(-1)?.original).toEqual(["1", "0"]);
  expect(() => solve(graph, { ...trip, origin: [103.002, 1.003] })).toThrow(
    "250 m",
  );
  expect(() => solve(graph, { ...trip, origin: trip.destination })).toThrow(
    "different",
  );
});

test("a nearby disconnected link cannot bridge a gap and inaccessible links are skipped", () => {
  const separated = {
    ...graph,
    compact: {
      pathTypes: classes,
      xy: [103, 1, 103.01, 1, 103.011, 1, 103.02, 1],
      links: [0, 1, 1100, 15, 1, 2, 3, 990, 3, 2],
    },
  };
  const destination: [number, number] = [103.011, 1];
  expect(() =>
    solve(separated, { ...trip, destination, mode: "walking" }),
  ).toThrow("connected");
  expect(solve(separated, { ...trip, destination }).stops[1]).toEqual([
    103.01, 1,
  ]);
});

test("cycling dismounts affect time and instructions but keep neutral ranking by distance", () => {
  const network = {
    ...graph,
    compact: {
      pathTypes: classes,
      xy: [103, 1, 103.002, 1, 103.004, 1],
      links: [0, 1, 250, 15, 1, 1, 2, 160, 63, 2, 0, 2, 440, 15, 3],
    },
  };
  const request: Request = {
    origin: [103.004, 1],
    destination: [103, 1],
    mode: "cycling",
    penalties: neutral,
  };
  const ride = solve(network, request);
  expect(ride.score).toBe(410);
  expect(ride.segments[0].attributes).toEqual({ pcn: true, dismount: true });
  expect(ride.segments[1].attributes).toEqual({ pcn: null });
  expect(ride.minutes).toBe(3);
  const walk = solve(network, { ...request, mode: "walking" });
  expect(walk.segments[0].attributes).toEqual({ pcn: true });
  expect(walk.minutes).toBe(6);
});

test("footpath and connector penalties can select a longer ride", () => {
  const network = {
    ...graph,
    compact: {
      pathTypes: classes,
      xy: [103, 1, 103.01, 1, 103.005, 1.01],
      links: [0, 1, 1000, 47, 1, 0, 2, 1400, 31, 2, 2, 1, 1400, 31, 2],
    },
  };
  const request: Request = {
    ...trip,
    origin: [103, 1],
    destination: [103.01, 1],
  };
  expect(solve(network, request).score).toBe(1000);
  const riding = solve(network, {
    ...request,
    penalties: { ...neutral, footpath: 3 },
  });
  expect(riding.metres).toBe(2800);
  expect(
    solve(network, {
      ...request,
      penalties: { ...neutral, footpath: 3, pcn: 0.5 },
    }).score,
  ).toBe(1400);
  const mixed = solve(network, {
    ...request,
    penalties: { ...neutral, footpath: 2 },
  });
  expect(mixed.score).toBe(2000);
  expect(mixed.segments[0].attributes.dismount).toBe(true);
  expect(
    solve(network, {
      ...request,
      mode: "walking",
      penalties: { ...neutral, footpath: 3 },
    }).score,
  ).toBe(1000);
});

test("an unreachable pin names the stop to move and keeps the failed leg", () => {
  const far: Request["origin"] = [103.002, 1.003];
  expect(() => solve(graph, { ...trip, origin: far })).toThrow(
    /Move Start within 250 m/,
  );
  expect(() => solve(graph, { ...trip, destination: far })).toThrow(
    /Move End within 250 m/,
  );
  expect(() =>
    solve(graph, { ...trip, waypoints: [trip.origin, far] }),
  ).toThrow(/Leg 2 .*Move Waypoint 2 within 250 m/);
});

test("opt-in server identifies the failed pin without sending coordinates", async () => {
  const { routingHandler } = await import("./handler");
  const handler = routingHandler(async () => graph);
  const response = await handler.post(
    new globalThis.Request("https://example.org/api/graph", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...trip,
        waypoints: [[103.002, 1.003]],
        serverConsent: true,
      }),
    }),
  );
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ unreachablePin: 1 });
});
