import { test, expect } from "bun:test";
import { alternatives, solve } from "./solve";
import type { Graph } from "./graph";
const graph: Graph = {
  schema: "routing.v1",
  version: "test",
  warning: "Limited coverage",
  expires: "2099-01-01",
  source: {
    attribution: "Test",
    sourceUrl: "",
    licence: "",
    licenceUrl: "",
    accessed: "",
    version: "",
  },
  nodes: { a: [103, 1], b: [103.001, 1], c: [103.002, 1], d: [103.001, 1.003] },
  edges: [
    { from: "a", to: "b", metres: 110, modes: ["walking", "cycling"] },
    { from: "b", to: "c", metres: 110, modes: ["walking"] },
    { from: "b", to: "d", metres: 340, modes: ["walking", "cycling"] },
    { from: "d", to: "c", metres: 350, modes: ["walking", "cycling"] },
  ],
};
test("shortest directed path starts midway along a segment and respects mode", () => {
  const request = {
    origin: [103.0005, 1.00001] as [number, number],
    destination: graph.nodes.c,
  };
  const walk = solve(graph, { ...request, mode: "walking" });
  expect(walk.metres).toBeCloseTo(165);
  expect(walk.geometry).toEqual([[103.0005, 1], graph.nodes.b, graph.nodes.c]);
  expect(solve(graph, { ...request, mode: "cycling" }).metres).toBeCloseTo(745);
});
test("rejects distant, reverse, coincident and disconnected endpoints", () => {
  const plan = (origin: [number, number], destination: [number, number]) =>
    solve(graph, { origin, destination, mode: "walking" });
  expect(() => plan([103, 1.01], graph.nodes.c)).toThrow("30 m");
  expect(() => plan([103.0007, 1], [103.0004, 1])).toThrow("connected");
  expect(() => plan(graph.nodes.a, graph.nodes.a)).toThrow("different");
  const isolated: Graph = {
    ...graph,
    edges: graph.edges.slice(0, 1).concat(graph.edges[3]),
  };
  expect(() =>
    solve(isolated, {
      mode: "walking",
      origin: graph.nodes.a,
      destination: graph.nodes.c,
    }),
  ).toThrow("connected");
  expect(plan([103.0002, 1], [103.0007, 1]).metres).toBeCloseTo(55);
});

const choice: Graph = {
  ...graph,
  attributes: { schema: "pcn.v1", pcn: false },
  nodes: { ...graph.nodes, d: [103.001, 1.001] },
  edges: [
    ...graph.edges.slice(0, 2),
    {
      from: "a",
      to: "d",
      metres: 160,
      modes: ["walking", "cycling"],
      attributes: { pcn: true },
    },
    {
      from: "d",
      to: "c",
      metres: 160,
      modes: ["walking", "cycling"],
      attributes: { pcn: true },
    },
  ],
};
const trip = {
  origin: choice.nodes.a,
  destination: choice.nodes.c,
  mode: "walking" as const,
};
test("Prefer PCN takes a longer connector without distorting distance or time", () => {
  expect(solve(choice, trip).metres).toBe(220);
  const route = solve(choice, { ...trip, weights: { pcn: 1 } });
  expect(route.metres).toBe(320);
  expect(route.score).toBe(160);
  expect(route.minutes).toBe(4);
  expect(route.geometry).toEqual([
    choice.nodes.a,
    choice.nodes.d,
    choice.nodes.c,
  ]);
});
test("equal weights reward overlapping evidence, never override access or penalize unknowns", () => {
  const mixed: Graph = {
    ...choice,
    attributes: { schema: "pcn.v1", pcn: false, shelter: null },
    edges: choice.edges.map((edge) =>
      edge.from === "a" && edge.to === "d"
        ? { ...edge, attributes: { pcn: true, shelter: true } }
        : edge.to === "c" && edge.from === "d"
          ? { ...edge, attributes: { pcn: null, shelter: null } }
          : edge,
    ),
  };
  const weighted = { ...trip, weights: { pcn: 1, shelter: 1 } };
  const route = solve(mixed, weighted);
  expect(route.metres).toBe(320);
  expect(route.score).toBe(200);
  expect(route.segments[1]).toEqual({
    original: ["d", "c"],
    metres: 160,
    attributes: { pcn: null, shelter: null },
  });
  const avoid = solve(mixed, {
    ...trip,
    mode: "cycling",
    weights: { pcn: -1, shelter: -1 },
  });
  expect(avoid.metres).toBe(320);
  expect(avoid.score).toBe(440);
});
test("an unavailable extension is omitted until compatible evidence returns", () => {
  const request = { ...trip, weights: Object.freeze({ pcn: 1 }) };
  const unavailable = solve({ ...choice, attributes: undefined }, request);
  expect(unavailable.omitted).toEqual(["pcn"]);
  expect(unavailable.score).toBe(220);
  expect(solve(choice, request).score).toBe(160);
});

function link(
  from: string,
  to: string,
  metres: number,
): Graph["edges"][number] {
  return { from, to, metres, modes: ["walking"] };
}

test("20% tolerance includes 120 and excludes 121 for a best score of 100", () => {
  const network = {
    ...graph,
    edges: [
      link("a", "b", 60),
      link("b", "c", 60),
      link("a", "d", 60),
      link("d", "c", 61),
      link("a", "c", 100),
    ],
  };
  expect(
    alternatives(network, { ...trip, tolerance: 20 }).map((r) => r.score),
  ).toEqual([100, 120]);
});

test("at zero tolerance keep three ties, skipping an 85% shared detour but accepting 75%", () => {
  const network: Graph = {
    ...graph,
    nodes: { ...graph.nodes, e: [103.001, 1.002], f: [103.001, 1.004] },
    edges: [
      link("a", "b", 75),
      link("b", "d", 10),
      link("d", "c", 15),
      link("d", "e", 5),
      link("e", "c", 10),
      link("b", "f", 20),
      link("f", "c", 5),
      link("a", "c", 100),
    ],
  };
  const { a, b, c, d, f } = network.nodes;
  expect(
    alternatives(network, { ...trip, tolerance: 0 }).map((r) => r.geometry),
  ).toEqual([
    [a, c],
    [a, b, d, c],
    [a, b, f, c],
  ]);
});

test("score tolerance allows a much longer rewarded path and stops at three results", () => {
  const network: Graph = {
    ...choice,
    nodes: { ...choice.nodes, e: [103.001, 1.002] },
    edges: [
      ...choice.edges,
      link("a", "c", 210),
      link("a", "e", 120),
      link("e", "c", 121),
    ],
  };
  expect(
    alternatives(network, {
      ...trip,
      weights: { pcn: 0.5 },
      tolerance: 15,
    }).map((r) => r.metres),
  ).toEqual([210, 220, 320]);
});

test("cycling visits ordered waypoints even when a later leg retraces the path", () => {
  const { a, b, c, d } = graph.nodes;
  const network: Graph = {
    ...graph,
    edges: [
      ...graph.edges,
      { from: "d", to: "b", metres: 340, modes: ["cycling"] },
    ],
  };
  const request = { origin: a, destination: c, mode: "cycling" as const };
  const direct = solve(network, { ...request, waypoints: [b, d] });
  expect(direct.geometry).toEqual([a, b, d, c]);
  const backtrack = solve(network, { ...request, waypoints: [d, b] });
  expect(backtrack.geometry).toEqual([a, b, d, b, d, c]);
  expect(backtrack.score).toBe(1480);
  expect(backtrack.minutes).toBe(6);
  expect(backtrack.stops).toEqual([a, d, b, c]);
});

test("reports the failed leg for disconnected or unsnappable waypoints", () => {
  const { b, d } = graph.nodes;
  const plan = (waypoints: [number, number][]) =>
    solve(graph, { ...trip, waypoints });
  expect(() => plan([d, b])).toThrow(/Leg 2 .*connected/);
  expect(() => plan([b, [103, 1.02]])).toThrow(/Leg 2 .*30 m/);
  expect(() => plan([b, b])).toThrow(/Leg 2 .*different/);
});

test("server and device agree on eligible paths, ordered stops and score", async () => {
  const { routingHandler } = await import("./handler");
  const handler = routingHandler(async () => graph);
  for (const mode of ["walking", "cycling"] as const) {
    const input = {
      mode,
      origin: graph.nodes.a,
      destination: graph.nodes.c,
      waypoints: [graph.nodes.b],
      weights: { pcn: 1 },
    };
    const post = (data: unknown) =>
      handler.post(
        new Request("https://example.org/api/graph", {
          method: "POST",
          body: JSON.stringify(data),
          headers: { "Content-Type": "application/json" },
        }),
      );
    expect((await post(input)).status).toBe(403);
    const response = await post({ ...input, serverConsent: true });
    const body = (await response.json()) as any;
    expect(body.routes).toEqual(alternatives(graph, input));
    expect(body.routes[0].score).toBe(mode === "walking" ? 220 : 800);
    expect(body.graph.nodes).toBeUndefined();
    const invalid = await post({
      ...input,
      serverConsent: true,
      origin: [103.01789, 1],
    });
    expect(invalid.status).toBe(422);
    expect(await invalid.text()).not.toContain("103.01789");
  }
});

import { journey, type Fix } from "./progress";

test("foreground progress holds through jitter, tunnel loss and unreliable fixes", () => {
  const route = solve(graph, trip);
  const live = journey(route, "walking");
  function fix(
    seconds: number,
    lng: number,
    accuracy = 4,
    heading: number | null = null,
  ): Fix {
    return { point: [103 + lng, 1], accuracy, heading, time: seconds * 1000 };
  }
  expect(live.update("denied").status).toBe("denied");
  expect(live.update(fix(1, 0)).metres).toBe(0);
  expect(live.update(fix(2, 0.00003)).metres).toBe(0);
  expect(live.update(fix(10, 0.0002)).metres).toBeCloseTo(22);
  expect(live.update(fix(11, 0.0018)).status).toBe("uncertain");
  expect(live.update(fix(20, 0.0004, 60)).metres).toBeCloseTo(22);
  expect(live.update(fix(21, 0.0004, 5, 270)).metres).toBeCloseTo(22);
  expect(live.update("lost").status).toBe("lost");
  expect(live.update(fix(99, 0.001)).metres).toBeCloseTo(22);
  expect(live.update(fix(100, 0.00101)).metres).toBeCloseTo(111.1);
  expect(live.update(fix(90, 0.0012)).metres).toBeCloseTo(111.1);
});

test("keeps the pinned journey until a publication withdraws its partially used edge", () => {
  const route = solve(graph, { ...trip, origin: [103.0005, 1] });
  const live = journey(route, "walking");
  const newer = { ...graph, version: "next", edges: graph.edges.slice(0, 2) };
  expect(live.update(newer).status).toBe("waiting");
  expect(route.version).toBe("test");
  expect(
    live.update({ ...newer, version: "closed", edges: [graph.edges[1]] })
      .status,
  ).toBe("closed");
  expect(live.update(graph).status).toBe("closed");
  expect(live.update("lost").status).toBe("closed");
});

test("a retraced leg only advances once direction is established", () => {
  const route = solve(
    {
      ...graph,
      edges: [graph.edges[0], { ...graph.edges[0], from: "b", to: "a" }],
    },
    {
      mode: "walking",
      origin: graph.nodes.a,
      waypoints: [graph.nodes.b],
      destination: graph.nodes.a,
    },
  );
  const live = journey(route, "walking");
  const turn = { point: graph.nodes.b, accuracy: 3, time: 1000, heading: 90 };
  live.update(turn);
  expect(live.update({ ...turn, time: 2000 }).metres).toBeCloseTo(110);
  const back: Fix = {
    point: [103.0008, 1],
    accuracy: 3,
    time: 9000,
    heading: null,
  };
  expect(live.update(back).metres).toBeCloseTo(110);
  expect(
    live.update({ ...back, time: 10000, heading: 270 }).metres,
  ).toBeCloseTo(132);
});

import { recovery } from "./recovery";
import type { Request as Plan } from "./solve";

test("only a sustained departure replans from GPS with outstanding stops and preferences", async () => {
  const plan = {
    ...trip,
    weights: { pcn: -1 },
    waypoints: [graph.nodes.b, [103.0018, 1] as [number, number]],
  };
  const requests: Plan[] = [];
  const live = recovery(
    solve(graph, plan),
    plan,
    async (input) => {
      requests.push(input);
      return solve(graph, input);
    },
    () => {},
  );
  const away = { point: graph.nodes.d, accuracy: 5, heading: null };
  const on = { ...away, point: graph.nodes.b };
  for (const time of [0, 1000]) await live.update({ ...on, time });
  for (const time of [2000, 5000]) await live.update({ ...away, time });
  await live.update({ ...on, time: 6000 });
  for (const time of [7000, 11000, 11000]) await live.update({ ...away, time });
  expect(requests).toHaveLength(0);
  await live.update({ ...away, time: 15000 });
  expect(requests).toEqual([
    { ...plan, origin: graph.nodes.d, waypoints: [[103.0018, 1]] },
  ]);
});

test("an unsnappable position reports failure once until tracking resumes", async () => {
  const attempts: number[] = [],
    states: string[] = [];
  const live = recovery(
    solve(graph, trip),
    trip,
    async (input) => {
      attempts.push(input.origin[0]);
      return solve(graph, input);
    },
    (progress) => states.push(progress.status),
  );
  const away: Fix = { point: [103, 1.01], time: 0, accuracy: 5, heading: null };
  for (const time of [0, 4000, 8000, 12000, 16000, 20000])
    await live.update({ ...away, time });
  expect(attempts).toHaveLength(1);
  expect(states.at(-1)).toBe("failed");
  await live.update({ ...away, point: trip.origin, time: 21000 });
  for (const time of [22000, 26000, 30000])
    await live.update({ ...away, time });
  expect(attempts).toHaveLength(2);
});

test("a withdrawal interrupts guidance, reroutes on the pinned network and cannot be undone by a stale graph", async () => {
  const states: string[] = [],
    replacements: number[] = [];
  const live = recovery(
    solve(graph, trip),
    trip,
    async (input, pinned) => solve(pinned!, input),
    (progress, replacement) => {
      states.push(progress.status);
      if (replacement) replacements.push(replacement.metres);
    },
    graph,
  );
  await live.update({
    point: trip.origin,
    time: 0,
    accuracy: 5,
    heading: null,
  });
  const closed = {
    ...graph,
    version: "closed",
    edges: graph.edges
      .filter((e) => e.from !== "b" || e.to !== "c")
      .map((e) => ({ ...e, metres: 999 })),
  };
  await live.update(closed);
  expect(states).toContain("closed");
  expect(replacements).toEqual([800]);
  await live.update(graph);
  await live.update({
    ...closed,
    version: "second",
    edges: graph.edges.slice(0, 2),
  });
  expect(states.at(-1)).toBe("closed");
  expect(replacements).toEqual([800]);
});

test("a closure supersedes an unfinished reroute even when its late result remains eligible", async () => {
  const delayed = Promise.withResolvers<ReturnType<typeof solve>>();
  const replacements: number[] = [];
  let calls = 0;
  const live = recovery(
    solve(graph, trip),
    trip,
    async (input) => {
      if (++calls === 1) return delayed.promise;
      return solve(graph, input);
    },
    (_, route) => {
      if (route) replacements.push(route.metres);
    },
  );
  const away = { point: graph.nodes.d, heading: null, accuracy: 5 };
  await live.update({ ...away, time: 0 });
  await live.update({ ...away, time: 4000 });
  const first = live.update({ ...away, time: 8000 });
  await live.update({
    ...graph,
    version: "closed",
    edges: graph.edges.slice(2),
  });
  delayed.resolve(solve(graph, { ...trip, origin: away.point }));
  await first;
  expect(replacements).toEqual([350]);
});

test("a closure before GPS waits for a usable fix and resumes tracking the detour", async () => {
  const states: string[] = [];
  const live = recovery(
    solve(graph, trip),
    trip,
    async (input, pinned) => solve(pinned!, input),
    (progress) => states.push(progress.status),
    graph,
  );
  await live.update({
    ...graph,
    version: "closed",
    edges: graph.edges.filter((e) => e.to !== "c" || e.from === "d"),
  });
  const start = { point: trip.origin, time: 1000, accuracy: 80, heading: null };
  await live.update(start);
  expect(states).toEqual(["closed"]);
  await live.update({ ...start, time: 2000, accuracy: 5 });
  expect(states.at(-1)).toBe("tracking");
});

import { guidance } from "./guidance";

test("navigation orders turns and announces each approach once despite jitter and GPS loss", () => {
  const route = solve(graph, {
    mode: "cycling",
    origin: graph.nodes.a,
    destination: graph.nodes.c,
  });
  const next = guidance(route);
  const at = (metres: number) => next({ status: "tracking", metres });
  expect(at(0)).toEqual({ instruction: "Turn left in 110 m", announce: false });
  expect(at(90)?.announce).toBe(true);
  expect(next({ status: "lost", metres: 90 })).toBeUndefined();
  expect(at(89)?.announce).toBe(false);
  expect(at(430)).toEqual({
    instruction: "Turn right in 20 m",
    announce: true,
  });
  expect(at(795)).toEqual({
    instruction: "Destination in 5 m",
    announce: true,
  });
});

function straightTrip(turn = false) {
  const edge = { ...graph.edges[0], metres: 100 };
  const route = solve(
    {
      ...graph,
      edges: [edge, { ...edge, from: "b", to: "a" }],
    },
    {
      mode: "walking",
      origin: graph.nodes.a,
      waypoints: turn ? [graph.nodes.b] : [],
      destination: turn ? graph.nodes.a : graph.nodes.b,
    },
  );
  const live = journey(route, "walking");
  let time = 0;
  return (x: number, heading = 90) =>
    live.update({
      point: [103 + x / 100000, 1],
      accuracy: turn ? 8 : 5,
      heading,
      time: (time += 4000),
    });
}

test("turnaround within GPS tolerance permits a confirmed return", () => {
  const fix = straightTrip(true);
  fix(94);
  expect(fix(94).metres).toBeCloseTo(94);
  fix(100);
  expect(fix(90, 270).metres).toBeCloseTo(110);
  expect(fix(80, 270).metres).toBeCloseTo(120);
});

test("repeated destination fixes confirm arrival inside the jitter margin", () => {
  const fix = straightTrip();
  fix(96);
  expect(fix(96).metres).toBeCloseTo(96);
  expect(fix(100).metres).toBeCloseTo(96);
  expect(fix(100).metres).toBeCloseTo(100);
});

test("withdrawal behind the traveller only matters when traversed again", () => {
  const published = { ...graph, edges: graph.edges.slice(1) };
  for (const retrace of [false, true]) {
    const route = solve(
      {
        ...graph,
        edges: [...graph.edges, { ...graph.edges[0], from: "b", to: "a" }],
      },
      { ...trip, waypoints: retrace ? [graph.nodes.b, graph.nodes.a] : [] },
    );
    const live = journey(route, "walking");
    const fix = { point: graph.nodes.b, accuracy: 4, heading: 90 };
    live.update({ ...fix, time: 1000 });
    expect(live.update({ ...fix, time: 2000 }).metres).toBeCloseTo(110);
    expect(
      live.update({
        ...published,
        edges: [...published.edges, { ...graph.edges[0], from: "b", to: "a" }],
      }).status,
    ).toBe(retrace ? "closed" : "tracking");
  }
});

test("repeated forks that exceed the trial search budget fail explicitly", () => {
  const fork: Graph = {
    ...graph,
    edges: ["b", "d"].flatMap((v) =>
      ["a", "c"].flatMap((u) => [
        {
          from: u,
          to: v,
          modes: ["walking"] as Graph["edges"][number]["modes"],
          metres: 100,
        },
        {
          from: v,
          to: u,
          modes: ["walking"] as Graph["edges"][number]["modes"],
          metres: 100,
        },
      ]),
    ),
  };
  expect(() =>
    solve(fork, {
      mode: "walking",
      origin: graph.nodes.a,
      waypoints: Array.from(
        { length: 8 },
        (_, i) => graph.nodes[i % 2 ? "a" : "c"],
      ),
      destination: graph.nodes.c,
    }),
  ).toThrow("fewer waypoints");
});

test("a single leg through eight successive forks still finds the shortest path", () => {
  const forks: Graph = { ...graph, nodes: { start: [103, 1] }, edges: [] };
  let from = "start";
  for (let i = 1; i <= 8; i++) {
    const to = "join" + i;
    forks.nodes[to] = [103 + i * 0.002, 1];
    for (const side of [-1, 1]) {
      const via = to + "/" + side;
      forks.nodes[via] = [103 + i * 0.002 - 0.001, 1 + side * 0.001];
      forks.edges.push(
        { from, to: via, modes: ["walking"], metres: 150 + side },
        { from: via, to, modes: ["walking"], metres: 150 },
      );
    }
    from = to;
  }
  const route = solve(forks, {
    mode: "walking",
    origin: forks.nodes.start,
    destination: forks.nodes.join8,
  });
  expect(route.metres).toBe(2392);
});
