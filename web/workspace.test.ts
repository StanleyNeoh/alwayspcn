import { savedAPI } from "./saved-api";
import { test, expect } from "bun:test";
import { workspaceAPI } from "./workspace-api";
import { createSessions } from "./auth";
import { Database } from "bun:sqlite";
import { betterAuth } from "better-auth";

test("two sessions share a workspace, isolated from other accounts and logged-out clients", async () => {
  const origin = "https://example.org";
  const options = {
    baseURL: origin + "/api/auth",
    secret: crypto.randomUUID(),
    database: new Database(":memory:"),
    emailAndPassword: { enabled: true },
  };
  const sessions = await createSessions(options, []);
  const auth = betterAuth(options);
  async function login(email: string, signup = true) {
    const args = {
      body: { email, name: "test", password: "test-password" },
      asResponse: true as const,
    };
    const response = signup
      ? await auth.api.signUpEmail(args)
      : await auth.api.signInEmail(args);
    return response.headers.getSetCookie()[0].split(";")[0];
  }
  const a = await login("one@example.org"),
    b = await login("one@example.org", false),
    stranger = await login("two@example.org");
  const documents = new Map<string, object>();
  const flags: import("./plugins").Flags = {};
  const store = {
    async listSaved(account: string) {
      return [...documents]
        .filter(([key]) => key.startsWith(account + "saved:"))
        .map(([, value]) => value as import("./saved").SavedItem);
    },
    async read(account: string, key: string) {
      return documents.get(account + key);
    },
    async write(account: string, key: string, value: object) {
      documents.set(account + key, value);
    },
  };
  const api = workspaceAPI(sessions, store, flags);
  const request = (cookie: string, value?: object) =>
    new Request(origin + "/api/workspace", {
      headers: { cookie, origin, "content-type": "application/json" },
      method: value ? "PUT" : "GET",
      body: JSON.stringify(value),
    });
  const initial = await (await api(request(a))).json();
  expect(initial.enabled).toContain("pcn-overlay");
  const saved = savedAPI(sessions, store, flags);
  const item = {
    plugin: "routing",
    id: crypto.randomUUID(),
    name: "Park ride",
    kind: "Profile",
    value: { weights: { pcn: 1 } },
  };
  const call = async (cookie: string, value?: object) => {
    const req = request(cookie, value);
    return saved(new Request(origin + "/api/saved", req));
  };
  expect((await call(a, item)).ok).toBeTrue();
  expect(await (await call(b)).json()).toEqual([item]);
  expect(await (await call(stranger)).json()).toEqual([]);
  flags.routing = { available: false };
  expect(await (await call(a)).json()).toEqual([]);
  expect((await call(b, item)).status).toBe(403);
  flags.routing = { available: true };
  expect(await (await call(a)).json()).toEqual([item]);
  const choices = {
    enabled: ["mapping", "pcn-overlay"],
    pins: ["pcn-overlay"],
    preferences: {
      "pcn-overlay": { visible: false },
      mapping: { style: "dark" },
    },
  };
  expect((await api(request(a, choices))).ok).toBeTrue();
  expect(await (await call(a)).json()).toEqual([]);
  flags["pcn-overlay"] = { guest: false };
  expect(await (await api(request(b))).json()).toEqual(choices);
  expect((await (await api(request(stranger))).json()).enabled).not.toContain(
    "pcn-overlay",
  );
  await sessions.handle(
    new Request(origin + "/api/auth/sign-out", {
      method: "POST",
      headers: { cookie: b, origin, "content-type": "application/json" },
      body: "{}",
    }),
  );
  expect((await call(b)).status).toBe(401);
  expect((await api(request(b))).status).toBe(401);
  expect((await api(request("", choices))).status).toBe(401);
});

import { Pool } from "pg";
import { accountDocuments } from "./documents";

test.skipIf(!process.env.APCN_TEST_DATABASE)(
  "concurrent first loads cannot replace a saved workspace",
  async () => {
    const pool = new Pool({ database: process.env.APCN_TEST_DATABASE, max: 1 });
    try {
      await pool.query("BEGIN");
      const schema = "workspace_" + crypto.randomUUID().replaceAll("-", "");
      await pool.query("CREATE SCHEMA " + schema);
      await pool.query("SET LOCAL search_path TO " + schema);
      const docs = await accountDocuments(pool);
      await docs.write("a", "workspace", { pins: ["routing"] });
      await docs.write("a", "saved", { items: [] });
      await docs.write("a", "workspace", { pins: [] }, true);
      expect(await docs.read("a", "workspace")).toEqual({ pins: ["routing"] });
      expect(await docs.read("b", "workspace")).toBeUndefined();
    } finally {
      await pool.query("ROLLBACK");
      await pool.end();
    }
  },
);
