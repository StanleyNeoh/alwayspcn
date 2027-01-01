import { expect, test } from "bun:test";
import type { Point } from "../mapping/contract";
import { neutral, sampleGraph } from "./fixture";
import { guidance, separation } from "./guidance";
import { activePath } from "./coverage";
import { solve } from "./solve";

// Local offsets in metres keep junctions and accuracy thresholds readable.
const point = (east: number, north = 0): Point => [
  103.83 + east / 111290,
  1.33 + north / 110574,
];

function trip(points: Point[], walkBike = -1) {
  const graph = sampleGraph(
    points
      .slice(1)
      .flatMap((p, i) => [
        i,
        i + 1,
        Math.round(separation(points[i], p)),
        i === walkBike ? 47 : 15,
        i,
      ]),
    points.flat(),
  );
  graph.compact.names = { 1: "Bridge Road" };
  return solve(graph, {
    origin: points[0],
    destination: points.at(-1)!,
    mode: "cycling",
    penalties: neutral,
  });
}

test("use signed changes of bearing, distance along the route and named exits", () => {
  const route = trip([point(0), point(200), point(200, 150), point(500, 150)]);
  const match = guidance(route, "cycling");
  expect(match(point(50, 6), 5)).toMatchObject({
    status: "on",
    remaining: expect.closeTo(600),
    ahead: expect.closeTo(150),
    minutes: 3,
    cue: { kind: "left", road: "Bridge Road" },
  });
  expect(match(point(200, 25), 6)).toMatchObject({
    cue: { kind: "right" },
    minutes: 2,
  });
  expect(match(point(400, 150), 5)).toMatchObject({
    cue: { kind: "destination" },
  });
  expect(match(point(500, 150), 5).status).toBe("arrived");
});

test("cycling guidance includes dismount time and prompts, walking ignores them", () => {
  const route = trip([point(0), point(100), point(500), point(750)], 1);
  const ride = guidance(route, "cycling");
  expect(ride(point(0), 5)).toMatchObject({
    minutes: 7,
    dismount: false,
    cue: { kind: "walk" },
  });
  expect(ride(point(100), 5)).toMatchObject({ minutes: 6, dismount: true });
  expect(ride(point(510), 5)).toMatchObject({ minutes: 1, dismount: false });
  expect(guidance(route, "walking")(point(0), 5)).toMatchObject({
    minutes: 10,
    dismount: false,
    cue: { kind: "destination" },
  });
});

test("visiting a waypoint unlocks the return leg without prematurely arriving at the start", () => {
  const graph = sampleGraph([0, 1, 400, 15, 10], [point(0), point(400)].flat());
  const route = solve(graph, {
    origin: point(0),
    destination: point(0),
    waypoints: [point(400)],
    mode: "walking",
    penalties: neutral,
  });
  const match = guidance(route, "walking");
  expect(match(point(0), 10)).toMatchObject({
    remaining: 800,
    passed: 0,
    cue: { kind: "turn-around" },
  });
  expect(match(point(100), 5)).toMatchObject({
    passed: 0,
    remaining: expect.closeTo(700),
  });
  expect(match(point(400), 5)).toMatchObject({ passed: 1, remaining: 400 });
  expect(match(point(200, 90), 5)).toMatchObject({ status: "off", passed: 1 });
  expect(match(point(0), 5).status).toBe("arrived");
});

test("off-route and imprecise fixes cannot finish a leg or skip a waypoint", () => {
  const graph = sampleGraph([0, 1, 700, 15, 10], [point(0), point(700)].flat());
  const route = solve(graph, {
    origin: point(0),
    destination: point(700),
    waypoints: [point(300)],
    mode: "walking",
    penalties: neutral,
  });
  const match = guidance(route, "walking", 2);
  expect(match(point(0), 5)).toMatchObject({ cue: { text: "Waypoint 3" } });
  expect(match(point(700), 5)).toMatchObject({ status: "off", passed: 0 });
  expect(match(point(300), 45)).toMatchObject({ passed: 0 });
  expect(match(point(300), 5)).toMatchObject({ passed: 1 });
  expect(match(point(700, 40), 5).status).toBe("off");
  expect(match(point(700), 45).status).toBe("on");
  expect(match(point(700), 5).status).toBe("arrived");
});

test("stay on the current branch at a crossing, and detect travel back along it", () => {
  const route = trip([
    point(0),
    point(400),
    point(400, 250),
    point(200, 250),
    point(200, -250),
  ]);
  const match = guidance(route, "walking");
  match(point(100), 4);
  const crossing = match(point(200, 4), 7);
  expect(crossing.status).toBe("on");
  if (crossing.status === "on") expect(crossing.remaining).toBeCloseTo(1150);
  expect(match(point(100), 4)).toMatchObject({ cue: { kind: "direction" } });
  expect(match(point(250), 4)).toMatchObject({ cue: { kind: "left" } });
});

test("a shallow bend only needs a cue at a genuine choice of paths", () => {
  const route = trip([point(0), point(200), point(400, 140)]);
  expect(guidance(route, "walking")(point(0), 4)).toMatchObject({
    cue: { kind: "destination" },
  });
  route.segments[1].junction = true;
  expect(guidance(route, "walking")(point(0), 4)).toMatchObject({
    cue: { kind: "bear-left" },
  });
});

test("the travelled line ends on the matched path and leaves the walk section highlighted ahead", () => {
  const route = trip([point(0), point(100), point(500), point(750)], 1);
  const state = guidance(route, "cycling")(point(240, 9), 6);
  expect(state.status).toBe("on");
  if (state.status !== "on") return;
  const [past, next, dismount] = activePath(route, true, state.cursor);
  expect(past.lines[0]).toEqual([point(0), point(100), point(240)]);
  expect(next.lines[0]).toEqual([point(240), point(500), point(750)]);
  expect(dismount.lines[0]).toEqual([point(240), point(500)]);
  expect(dismount.dashed).toBe(true);
  expect(route.geometry).toEqual([
    point(0),
    point(100),
    point(500),
    point(750),
  ]);
});

test("when a dismount begins at a turn, both instructions survive", () => {
  const route = trip([point(0), point(100), point(100, 100)], 1);
  const match = guidance(route, "cycling");
  expect(match(point(70), 4)).toMatchObject({
    cue: { kind: "left", walk: true },
    dismount: false,
  });
  expect(match(point(100, 12), 4)).toMatchObject({ dismount: true });
});

test("directions resume after reversing course, before returning to the furthest point", () => {
  const match = guidance(trip([point(0), point(800)]), "walking");
  match(point(450), 5);
  expect(match(point(250), 5)).toMatchObject({ cue: { kind: "direction" } });
  expect(match(point(255), 5)).toMatchObject({ cue: { kind: "direction" } });
  expect(match(point(285), 5)).toMatchObject({ cue: { kind: "destination" } });
});

test("two good fixes can straddle a waypoint, but a long gap or parallel path cannot skip it", () => {
  const graph = sampleGraph([0, 1, 700, 15, 10], [point(0), point(700)].flat());
  const route = solve(graph, {
    origin: point(0),
    destination: point(700),
    waypoints: [point(300)],
    mode: "walking",
    penalties: neutral,
  });
  const cross = (offset: number, time: number) => {
    const match = guidance(route, "walking");
    match(point(275, offset), 6, 1000);
    return match(point(335, offset), 6, time);
  };
  expect(cross(3, 9000)).toMatchObject({
    passed: 1,
    remaining: expect.closeTo(365),
  });
  expect(cross(23, 9000)).toMatchObject({ passed: 0, status: "off" });
  expect(cross(3, 60000)).toMatchObject({ passed: 0, status: "off" });
});
