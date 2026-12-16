import { test, expect } from "bun:test";
import { library } from "../web/plugins";
import { catalog, resources } from "../web/catalog";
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

import { destinations } from "./platform";
test("one wide shortcut, all workflows retained in launcher", () => {
  const choices = { enabled: ["a", "b"], pins: ["b", "a"], preferences: {} };
  expect(destinations(400, choices, ["a", "b"])).toEqual(["b"]);
  expect(destinations(320, choices, ["a", "b"])).toEqual([]);
  expect(destinations(400, choices, ["a"])).toEqual(["a"]);
});

import { routing } from "./routing";
test("native guest route uses only a graph download, with integrity verification", async () => {
  const payload = JSON.stringify({
    schema: "routing.v1",
    expires: "2099-01-01",
    nodes: { a: [103, 1], b: [103.001, 1] },
    edges: [{ from: "a", to: "b", metres: 111, modes: ["walking"] }],
  });
  const version = new Bun.CryptoHasher("sha256").update(payload).digest("hex");
  const planner = routing(
    async (params, signal, body) => {
      expect(params.toString()).toBe("");
      expect(body).toBeUndefined();
      return Response.json({ version, payload });
    },
    async (input) => new Bun.CryptoHasher("sha256").update(input).digest("hex"),
  );
  const routes = await planner(
    { origin: [103, 1], destination: [103.001, 1], mode: "walking" },
    new AbortController().signal,
  );
  expect(routes[0].metres).toBe(111);
});

import { client } from "./api";
test("client keeps proxy prefix, sends signed token to same site, then clears on failed logout", async () => {
  const seen: string[] = [];
  const api = client("https://example.org/proxy/3000/", async (url, init) => {
    seen.push(url + " " + new Headers(init.headers).get("authorization"));
    return new Response(null, { status: url.endsWith("sign-out") ? 503 : 200 });
  });
  api.session("signed");
  await api.request("workspace");
  await expect(api.logout()).rejects.toThrow();
  await api.request("session");
  expect(seen).toEqual([
    "https://example.org/proxy/3000/api/workspace Bearer signed",
    "https://example.org/proxy/3000/api/auth/sign-out Bearer signed",
    "https://example.org/proxy/3000/api/session null",
  ]);
  expect(() => client("http://example.org/")).toThrow();
});

test("server calculation requires consent on each request and never retries locally", async () => {
  const input = {
    origin: [103, 1],
    destination: [103.001, 1],
    mode: "walking",
  };
  let calls = 0,
    allowed = false;
  const calculate = routing(
    async (params, signal, body) => {
      calls++;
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

import { placeActions } from "./contract";
test("only active tools can offer actions at a destination", () => {
  const providers = new Map([
    ["spare", { placeAction: ([x]) => (x === 103 ? "Inspect" : undefined) }],
  ]);
  expect(placeActions(providers, [103, 1])).toEqual([
    { id: "spare", label: "Inspect" },
  ]);
  expect(placeActions(providers, [104, 1])).toEqual([]);
  providers.clear();
  expect(placeActions(providers, [103, 1])).toEqual([]);
});
