import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { betterAuth } from "better-auth";
import { applicationOrigin } from "./origin";
import { createSessions } from "./auth";

const origin = "https://example.org";
const options = {
  baseURL: origin + "/api/auth",
  secret: crypto.randomUUID(),
  database: new Database(":memory:"),
  emailAndPassword: { enabled: true },
  session: { expiresIn: 2, disableSessionRefresh: true },
};
const sessions = await createSessions(options, []);
function request(path: string, cookie = "") {
  return new Request(origin + path, { headers: { cookie } });
}

test("account deployments report missing runtime settings without exposing values", () => {
  const { exitCode, stderr } = Bun.spawnSync(
    [process.execPath, "--no-env-file", "-e", 'await import("./sessions")'],
    {
      cwd: import.meta.dir,
      env: {
        APCN_REQUIRE_ACCOUNTS: "true",
        APCN_URL: origin,
        APCN_AUTH_DATABASE_URL: "postgresql://app:private-value@db/planner",
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
      },
    },
  );
  expect(exitCode).toBe(1);
  const message = stderr.toString();
  expect(message).toContain(
    "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET",
  );
  expect(message).not.toContain("private-value");
});

test("guests cannot access the account workspace", async () => {
  const response = await sessions.protect(
    request("/api/workspace"),
    "account",
    () => Response.json("private"),
  );
  expect(response.status).toBe(401);
});

async function signIn() {
  const response = await betterAuth(options).api.signUpEmail({
    body: {
      email: crypto.randomUUID() + "@example.org",
      name: "Test",
      password: crypto.randomUUID(),
    },
    asResponse: true,
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.getSetCookie()[0]!;
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  return cookie.split(";")[0];
}

test("a valid account needs explicit admin privileges and logout revokes its cookie", async () => {
  const cookie = await signIn();
  const req = request("/api/session", cookie);
  const session = await sessions.handle(req);
  const { account } = await session.json();
  expect(account.admin).toBeFalse();
  const page = () => new Response("ok");
  expect((await sessions.protect(req, "admin", page)).status).toBe(403);
  const privileged = await createSessions(options, [account.id]);
  expect((await privileged.protect(req, "admin", page)).status).toBe(200);
  const logout = (origin: string) =>
    sessions.handle(
      new Request("http://localhost/api/auth/sign-out", {
        method: "POST",
        headers: { origin, cookie, "content-type": "application/json" },
        body: "{}",
      }),
    );
  expect((await logout("https://other.example")).status).toBe(403);
  expect((await sessions.protect(req, "account", page)).status).toBe(200);
  expect((await logout(origin)).status).toBe(200);
  expect(await sessions.account(req)).toBeNull();
});

test("Google uses the application origin for callbacks and cancellation leaves guest access", async () => {
  const google = await createSessions(
    {
      ...options,
      socialProviders: {
        google: { clientId: "fixture", clientSecret: "fixture" },
      },
    },
    [],
  );
  const session = await google.handle(
    new Request("http://localhost/api/session"),
  );
  expect(await session.json()).toMatchObject({
    google: true,
    authOrigin: origin,
  });
  const start = (site: string) =>
    google.handle(
      new Request("http://localhost/api/auth/sign-in/social", {
        method: "POST",
        headers: { origin: site, "content-type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL: site + "/auth-return",
          errorCallbackURL: site + "/auth-return",
          disableRedirect: true,
        }),
      }),
    );
  const wrongSite = await start("https://example2.org");
  expect(wrongSite.status).toBe(403);
  expect(wrongSite.headers.has("set-cookie")).toBeFalse();
  const response = await start(origin);
  expect(response.status).toBe(200);
  const url = new URL((await response.json()).url);
  expect(url.hostname).toBe("accounts.google.com");
  expect(url.searchParams.get("client_id")).toBe("fixture");
  expect(url.searchParams.get("redirect_uri")).toBe(
    options.baseURL + "/callback/google",
  );
  const state = url.searchParams.get("state");
  const cookie = response.headers
    .getSetCookie()
    .map((s) => s.split(";")[0])
    .join("; ");
  const cancelled = request(
    "/api/auth/callback/google?error=access_denied&state=" + state,
    cookie,
  );
  const redirect = await google.handle(cancelled);
  expect(redirect.headers.get("location")).toStartWith(origin + "/auth-return");
  expect(await google.account(cancelled)).toBeNull();
});

test("expired sessions return to guest access", async () => {
  const req = request("/api/session", await signIn());
  expect(await sessions.account(req)).not.toBeNull();
  await Bun.sleep(2100);
  expect(await sessions.account(req)).toBeNull();
});

test("plugin changes require an administrator and a matching origin", async () => {
  const cookie = await signIn();
  const { account } = await (
    await sessions.handle(request("/api/session", cookie))
  ).json();
  const privileged = await createSessions(options, [account.id]);
  const change = (auth: typeof sessions, origin: string, cookie: string) =>
    auth.protect(
      new Request("http://localhost/api/plugins", {
        method: "POST",
        headers: { origin, cookie },
      }),
      "admin",
      () => new Response("ok"),
    );
  expect((await change(sessions, origin, "")).status).toBe(401);
  expect((await change(sessions, origin, cookie)).status).toBe(403);
  expect(
    (await change(privileged, "https://other.example", cookie)).status,
  ).toBe(403);
  expect((await change(privileged, origin, cookie)).status).toBe(200);
});

test("installed session can open account data and revoke its signed token", async () => {
  const cookie = await signIn();
  const headers = {
    origin,
    authorization: "Bearer " + cookie.split("=")[1],
    "content-type": "application/json",
  };
  const req = new Request(origin + "/api/session", { headers });
  expect(await sessions.account(req)).toBeTruthy();
  expect(
    (
      await sessions.handle(
        new Request(origin + "/api/auth/sign-out", {
          headers,
          method: "POST",
          body: "{}",
        }),
      )
    ).ok,
  ).toBeTrue();
  expect(await sessions.account(req)).toBeNull();
});

test("installed exchange rejects malformed Google identity and wrong origin without issuing a session", async () => {
  const google = await createSessions(
    {
      ...options,
      socialProviders: {
        google: { clientId: "fixture", clientSecret: "fixture" },
      },
    },
    [],
  );
  function exchange(origin: string) {
    return google.handle(
      new Request("https://example.org/api/auth/installed", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ token: "invalid" }),
      }),
    );
  }
  expect((await exchange("https://other.invalid")).status).toBe(403);
  const result = await exchange(origin);
  expect(result.status).toBe(401);
  expect(result.headers.has("set-cookie")).toBeFalse();
});

test("the deployment is one origin with loopback HTTP allowed for web development", () => {
  expect(applicationOrigin(origin + "/")).toBe(origin);
  expect(applicationOrigin("http://127.0.0.1:3000", true)).toBe(
    "http://127.0.0.1:3000",
  );
  for (const site of [
    origin + "/app/",
    origin + "?x",
    origin + "#app",
    "https://name@example.org",
    "ftp://localhost",
    "http://example.org",
  ])
    expect(() => applicationOrigin(site, true)).toThrow();
});
