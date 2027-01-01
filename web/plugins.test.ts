import { expect, test } from "bun:test";
import { authorizedServices, library, type Manifest } from "./plugins";
import { catalog as stock } from "./catalog";

test("only routing receives the optional navigation services in the stock workspace", () => {
  const services = { speech: () => {}, wakeLock: () => {}, compass: () => {} };
  for (const item of stock)
    expect(authorizedServices(item, services)).toEqual(
      item.id === "routing" ? services : {},
    );
});

function plugin(id: string, required: string[] = []): Manifest {
  return {
    id,
    name: id,
    version: "1",
    platforms: ["web"],
    audience: "everyone",
    extends: [],
    capabilities: [],
    permissions: [],
    required: required.map((id) => ({ id, version: "1" })),
    optional: [],
    datasets: [],
    optionalData: [],
    guest: true,
  };
}
const example = [
  plugin("base"),
  plugin("extra"),
  plugin("mid", ["base"]),
  { ...plugin("top", ["mid"]), optional: ["extra"] },
];
test("one approval enables missing requirements only and removal identifies all affected dependents", () => {
  const catalog = library(example, [], {}, true);
  expect(catalog.enable("top", [])).toEqual(["base", "mid", "top"]);
  expect(catalog.disable("base", ["extra", "base", "mid", "top"])).toEqual([
    "base",
    "mid",
    "top",
  ]);
});
test("ineligible transitive requirements block activation and stale saved choices", () => {
  for (const base of [
    plugin("base", ["top"]),
    { ...plugin("base"), platforms: ["native"] },
    { ...plugin("base"), version: "2" },
    { ...plugin("base"), datasets: ["private"] },
    { ...plugin("base"), guest: false },
    plugin("missing"),
  ]) {
    const catalog = library(
      [base, ...example.slice(1)],
      [{ id: "private", audience: "account" }],
      {},
      false,
    );
    expect(() => catalog.enable("top", ["mid"])).toThrow();
    expect(catalog.active(["base", "extra", "mid", "top"])).toEqual(
      base.version === "2" ? ["base", "extra"] : ["extra"],
    );
  }
});
import { registry } from "./registry";
test("admin changes are audited, suspension preserves guest membership and stops API, tile and dataset reads", async () => {
  const audit: unknown[] = [];
  const api = registry(
    example.map((p) => ({
      ...p,
      mandatoryGuest: p.id === "base",
      datasets: ["paths"],
      optionalData: ["tiles"],
    })),
    [
      { id: "paths", audience: "everyone" },
      { id: "tiles", audience: "account" },
    ],
    {},
    async (event) => {
      audit.push(event);
    },
  );
  const read = (user: boolean, data?: string) =>
    api.serve(user, "top", data, async () => new Response("ok"));
  expect((await read(false, "tiles")).status).toBe(403);
  expect((await read(true, "tiles")).status).toBe(200);
  expect((await read(true, "undeclared")).status).toBe(403);
  expect((await api.change("a", { id: "base", guest: false })).status).toBe(
    400,
  );
  expect((await api.change("a", { id: "mid", guest: false })).ok).toBeTrue();
  expect((await read(false)).status).toBe(403);
  expect((await read(true)).status).toBe(200);
  await api.change("a", { id: "base", available: false });
  for (const resource of [undefined, "paths", "tiles"])
    expect((await read(true, resource)).status).toBe(403);
  expect(audit).toMatchObject([
    { actor: "a", id: "mid", guest: false },
    { actor: "a", id: "base", available: false },
  ]);
  expect(api.flags.base.guest).toBeUndefined();
});
test("guest settings cannot bypass required membership, even during suspension", async () => {
  const api = registry(
    [plugin("base"), { ...plugin("journey", ["base"]), mandatoryGuest: true }],
    [],
    { journey: { available: false } },
    async () => {},
  );
  expect((await api.change("admin", { id: "base", guest: false })).status).toBe(
    400,
  );
  expect(
    (await api.change("admin", { id: "journey", available: true })).ok,
  ).toBeTrue();
  expect(
    (
      await api.serve(
        false,
        "journey",
        undefined,
        async () => new Response("ok"),
      )
    ).ok,
  ).toBeTrue();
});
