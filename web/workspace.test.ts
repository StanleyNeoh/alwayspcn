import { test, expect } from "bun:test";
import { Pool } from "pg";
import { workspaceStore } from "./workspace-store";
import type { Choices } from "./workspace";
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
  const workspaces = new Map<string, Choices>();
  const flags: import("./plugins").Flags = {};
  const store = {
    async read(account: string) {
      return workspaces.get(account);
    },
    async write(account: string, choices: Choices) {
      workspaces.set(account, choices);
    },
  };
  const api = workspaceAPI(sessions, store, flags);
  const accounts = new Map<string, string>();
  for (const cookie of [a, b, stranger]) {
    const user = await sessions.account(
      new Request(origin, { headers: { cookie } }),
    );
    accounts.set(cookie, user!.id);
  }
  const request = (cookie: string, value?: object) =>
    new Request(origin + "/api/workspace", {
      headers: {
        cookie,
        origin,
        "content-type": "application/json",
        "X-Account": accounts.get(cookie) ?? "",
      },
      method: value ? "PUT" : "GET",
      body: JSON.stringify(value),
    });
  const missing = request(a);
  missing.headers.delete("X-Account");
  expect((await api(missing)).status).toBe(403);
  const switched = request(a, {});
  switched.headers.set("X-Account", accounts.get(stranger)!);
  expect((await api(switched)).status).toBe(403);
  const initial = await (await api(request(a))).json();
  expect(initial.enabled).toContain("pcn-overlay");
  const choices = {
    enabled: ["mapping", "pcn-overlay"],
    pins: ["pcn-overlay"],
    preferences: {
      "pcn-overlay": { visible: false },
      mapping: { style: "dark" },
    },
  };
  expect((await api(request(a, { ...choices, account: "b" }))).status).toBe(
    400,
  );
  expect((await api(request(a, choices))).ok).toBeTrue();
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
  expect((await api(request(b))).status).toBe(401);
  expect((await api(request("", choices))).status).toBe(401);
});

test.skipIf(!process.env.APCN_TEST_DATABASE)(
  "concurrent first loads cannot replace a saved workspace",
  async () => {
    const pool = new Pool({ database: process.env.APCN_TEST_DATABASE, max: 1 });
    try {
      await pool.query("BEGIN");
      const schema = "workspace_" + crypto.randomUUID().replaceAll("-", "");
      await pool.query("CREATE SCHEMA " + schema);
      await pool.query("SET LOCAL search_path TO " + schema);
      const store = await workspaceStore(pool);
      const first = {
        enabled: ["mapping", "routing"],
        pins: ["routing"],
        preferences: {},
      };
      await store.write("a", first);
      await store.write("a", { ...first, pins: [] }, true);
      expect(await store.read("a")).toEqual(first);
      expect(await store.read("b")).toBeUndefined();
    } finally {
      await pool.query("ROLLBACK");
      await pool.end();
    }
  },
);
