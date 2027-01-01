import { test, expect, setSystemTime } from "bun:test";
import { catalog, resources } from "../web/catalog";
import type { Point } from "../web/mapping/contract";
import { authorizedServices, library } from "../web/plugins";
import { coverage } from "../web/routing/coverage";
import { sampleGraph, envelope, neutral } from "../web/routing/fixture";
import { defaultPenalties, pathTypes } from "../web/routing/penalties";
import { alternatives, type Request } from "../web/routing/solve";
import { directionsRequest } from "../web/routing/stops";
import { client } from "./api";
import { mapLink, placeActions } from "./contract";
import { routing } from "./routing";

for (const platform of ["web", "ios", "android"]) {
  test(
    platform +
      " guest gets stock map, overlay, route and operational suspension",
    () => {
      const access = library(catalog, resources, {}, false, platform);
      expect(access.active(catalog.map((p) => p.id))).toEqual([
        "mapping",
        "pcn-overlay",
        "routing",
      ]);
      expect(() => access.enable("weather", [])).toThrow("Sign in");
      expect(
        library(
          catalog,
          resources,
          { routing: { available: false } },
          false,
          platform,
        ).active(["mapping", "routing"]),
      ).toEqual(["mapping"]);
    },
  );
}

const input: Request = {
  origin: [103, 1],
  destination: [103.001, 1],
  mode: "walking",
  penalties: neutral,
};
test("native guest route uses only a graph download, with integrity verification", async () => {
  const { payload } = envelope();
  const version = new Bun.CryptoHasher("sha256").update(payload).digest("hex");
  const planner = routing(
    async (params, _signal, body) => {
      expect(params.toString()).toBe("compress=gzip");
      expect(body).toBeUndefined();
      return Response.json({ version, payload });
    },
    async (input) => new Bun.CryptoHasher("sha256").update(input).digest("hex"),
  );
  const routes = await planner(input, new AbortController().signal);
  expect(routes[0].metres).toBe(111);
});

test("client sends signed token to same site, then clears on failed logout", async () => {
  const seen: string[] = [];
  const api = client("https://example.org/", async (url, init) => {
    seen.push(url + " " + new Headers(init.headers).get("authorization"));
    return new Response(null, { status: url.endsWith("sign-out") ? 503 : 200 });
  });
  api.session("signed");
  await api.request("workspace");
  await expect(api.logout()).rejects.toThrow();
  await api.request("session");
  expect(seen).toEqual([
    "https://example.org/api/workspace Bearer signed",
    "https://example.org/api/auth/sign-out Bearer signed",
    "https://example.org/api/session null",
  ]);
  for (const site of [
    "http://example.org/",
    "http://localhost:3000",
    "https://example.org/app/",
    "https://user:password@example.org/",
    "https://example.org?auth",
  ])
    expect(() => client(site)).toThrow();
});

test("server calculation requires consent on each request and never retries locally", async () => {
  let calls = 0,
    allowed = false;
  const calculate = routing(
    async (params, _signal, body) => {
      calls++;
      expect(params.toString()).toBe("");
      expect(body).toEqual({ ...input, serverConsent: true });
      return new Response(null, { status: 503 });
    },
    async () => "",
    async () => allowed,
  );
  const signal = new AbortController().signal;
  await expect(calculate(input, signal, true)).rejects.toThrow("permission");
  expect(calls).toBe(0);
  allowed = true;
  await expect(calculate(input, signal, true)).rejects.toThrow("Server");
  expect(calls).toBe(1);
});

test("only active tools can offer actions at a destination", () => {
  const providers = new Map([
    [
      "spare",
      { placeAction: ([x]: Point) => (x === 103 ? "Inspect" : undefined) },
    ],
  ]);
  expect(placeActions(providers, [103, 1])).toEqual([
    { id: "spare", label: "Inspect" },
  ]);
  expect(placeActions(providers, [104, 1])).toEqual([]);
  providers.clear();
  expect(placeActions(providers, [103, 1])).toEqual([]);
});

test("offline planning rechecks the cache and clears it on rejection or tampering", async () => {
  let raw: string | undefined;
  const cache = {
    get: () => raw,
    put: (data: string) => {
      raw = data;
    },
    clear: () => {
      raw = undefined;
    },
  };
  const { payload } = envelope();
  const digest = async (data: string) =>
    new Bun.CryptoHasher("sha256").update(data).digest("hex");
  const version = await digest(payload);
  const signal = new AbortController().signal;
  const offline = () =>
    routing(
      async () => {
        throw TypeError("offline");
      },
      digest,
      undefined,
      cache,
    );
  await routing(
    async () => Response.json({ payload, version }),
    digest,
    undefined,
    cache,
  )(input, signal);
  expect((await offline()(input, signal))[0].metres).toBe(111);
  raw = JSON.stringify({ payload, version: "fake" });
  await expect(offline()(input, signal)).rejects.toThrow("integrity");
  expect(raw).toBeUndefined();
  raw = JSON.stringify({ payload, version });
  await expect(
    routing(
      async () => new Response(null, { status: 403 }),
      digest,
      undefined,
      cache,
    )(input, signal),
  ).rejects.toThrow();
  expect(raw).toBeUndefined();
});

test("the map and legend distinguish known PCN and include unknown distance in the total", () => {
  const result = coverage({
    metres: 100,
    geometry: [
      [103, 1],
      [103, 2],
      [103, 3],
    ],
    segments: [
      { attributes: { pcn: true }, metres: 60 },
      { attributes: { pcn: null }, metres: 40 },
    ],
  });
  expect(result.label).toBe("60% PCN");
  expect(result.description).toBe("60% PCN · 40 m unknown");
  expect(result.strokes).toEqual([
    {
      color: "#5141d6",
      label: "Other sections",
      lines: [
        [
          [103, 2],
          [103, 3],
        ],
      ],
    },
    {
      color: "#00845e",
      label: "Park connector",
      lines: [
        [
          [103, 1],
          [103, 2],
        ],
      ],
    },
  ]);
});

test("share uses the configured web map fragment with only the chosen view", () => {
  expect(mapLink("https://example.test", [103.822176, 1.340493], 15)).toBe(
    "https://example.test/#map=1.340493,103.822176,15.00",
  );
});

test("a replacement layer gets no location service", () => {
  const services = { location: { locate() {} } };
  const layer = catalog.find((p) => p.id === "pcn-overlay")!;
  const replacement = { ...layer, id: "replacement" };
  expect(authorizedServices(replacement, services)).toEqual({});
  expect(
    authorizedServices(catalog.find((p) => p.id === "routing")!, services),
  ).toEqual(services);
});

test("only cycling marks sections where riders must walk bikes", () => {
  const route = {
    metres: 230,
    geometry: [
      [103, 1],
      [103, 2],
      [103, 3],
    ] as [number, number][],
    segments: [
      { attributes: { dismount: false }, metres: 140 },
      { attributes: { dismount: true }, metres: 90 },
    ],
  };
  expect(coverage(route, true).strokes.find((s) => s.dashed)).toEqual({
    label: "Walk your bike · 90 m total",
    color: "#d95009",
    dashed: true,
    lines: [
      [
        [103, 2],
        [103, 3],
      ],
    ],
  });
  expect(coverage(route, false).strokes.some((s) => s.dashed)).toBeFalse();
});

test("a cached graph revalidates without re-downloading or sending the trip", async () => {
  const { payload } = envelope();
  const calls: string[] = [];
  const plan = routing(
    async (query) => {
      calls.push(query.toString());
      return calls.length === 1
        ? Response.json({ payload, version: "pinned" })
        : new Response(null, { status: 204 });
    },
    async () => "pinned",
  );
  const run = () => plan(input, new AbortController().signal);
  await run();
  expect((await run())[0].metres).toBe(111);
  expect(calls).toEqual(["compress=gzip", "compress=gzip&known=pinned"]);
});

test("a graph expiring during revalidation cannot be reused", async () => {
  const { payload } = envelope();
  const plan = routing(
    async (query) => {
      if (!query.has("known"))
        return Response.json({ payload, version: "pinned" });
      setSystemTime(new Date("2099-01-01"));
      return new Response(null, { status: 204 });
    },
    async () => "pinned",
  );
  const run = () => plan(input, new AbortController().signal);
  try {
    await run();
    await expect(run()).rejects.toThrow();
  } finally {
    setSystemTime();
  }
});

test("native Singapore planning handles every road rate locally and rejects unclassified releases", async () => {
  const compact = {
    xy: [103.8, 1.31, 103.81, 1.31, 103.805, 1.312],
    links: [0, 1, 1100, (2 << 6) | 15, 1, 0, 2, 640, 31, 2, 2, 1, 640, 31, 2],
    pathTypes: [
      "road_local",
      "cycling_path",
      "road_major",
      "road_secondary",
      "footpath",
    ],
  };
  function release(id: string, classified = true) {
    const payload = JSON.stringify({
      schema: "routing.v1",
      expires: "2099-01-01",
      source: { ...sampleGraph().source, id },
      compact: classified ? compact : { ...compact, pathTypes: undefined },
    });
    return {
      payload,
      version: new Bun.CryptoHasher("sha256").update(payload).digest("hex"),
    };
  }
  let active = release("singapore");
  const plan = routing(
    async (query, _signal, body) => {
      expect(body).toBeUndefined();
      expect(
        [...query.keys()].every((k) => k === "known" || k === "compress"),
      ).toBeTrue();
      return query.get("known") === active.version
        ? new Response(null, { status: 204 })
        : Response.json(active);
    },
    async (s) => new Bun.CryptoHasher("sha256").update(s).digest("hex"),
  );
  const signal = new AbortController().signal;
  const graph = { ...JSON.parse(active.payload), version: active.version };
  const trip = directionsRequest(
    [
      [103.8, 1.31],
      [103.81, 1.31],
    ],
    "cycling",
    defaultPenalties,
  )!;
  expect((await plan(trip, signal))[0].metres).toBe(1280);
  for (const key of pathTypes) {
    const input = { ...trip, penalties: { ...defaultPenalties, [key]: 5 } };
    const result = await plan(input, signal);
    expect(result).toEqual(alternatives(graph, input));
    expect(result[0].metres).toBe(key === "pcn" ? 1100 : 1280);
  }
  active = release("singapore", false);
  await expect(plan(trip, signal)).rejects.toThrow("Singapore graph");
  active = release("northeast-shared");
  await expect(plan(trip, signal)).rejects.toThrow("Singapore graph");
});
