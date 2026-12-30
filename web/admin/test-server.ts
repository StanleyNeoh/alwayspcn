// Standalone loopback fixture. Never imported by the application.
import { Database } from "bun:sqlite";
import { betterAuth } from "better-auth";
import { createSessions } from "../auth";

if (!process.env.PGDATABASE?.startsWith("apcn_test_"))
  throw Error("Use a test database");
const { PGHOST, PGDATABASE, PGPORT, PGUSER } = process.env;
const db = new URL("postgres://localhost/" + PGDATABASE);
db.username = PGUSER ?? "";
db.port = PGPORT ?? "5432";
if (PGHOST?.startsWith("/")) db.searchParams.set("host", PGHOST);
else db.hostname = PGHOST ?? "localhost";
process.env.APCN_REGISTRY_DATABASE_URL = db.href;
process.env.APCN_RECOVERY_DATABASE_URL = db.href;
let paused = false;
let stage = 0;
const airflow = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(req) {
    const path = new URL(req.url).pathname.replace(
      /^\/api\/v2\/dags\/pcn_paths/,
      "",
    );
    const reject = new Response("secret", { status: 503 });
    if (req.headers.get("authorization") !== "Bearer secret" || stage === 5)
      return reject;
    const run = {
      dag_run_id: "manual__1",
      state: "failed",
      conf: { secret: true },
    };
    if (req.method === "GET")
      return Response.json(
        path === "/dagRuns" ? { dag_runs: [run] } : { is_paused: paused },
      );
    const body = await req.json();
    if (
      path === "/dagRuns/manual__1/clear" &&
      stage === 0 &&
      body.only_failed &&
      body.dry_run === false
    ) {
      stage++;
      return Response.json(run);
    }
    if (
      path === "" &&
      req.method === "PATCH" &&
      [1, 2].includes(stage) &&
      body.is_paused === !paused
    ) {
      paused = !paused;
      stage++;
      return Response.json({ is_paused: paused });
    }
    if (
      path === "/dagRuns" &&
      body.logical_date === null &&
      ((stage === 3 && !body.conf.backfill) ||
        (stage === 4 && body.conf.backfill?.length === 64))
    ) {
      stage++;
      return Response.json(run);
    }
    return reject;
  },
});
process.env.APCN_AIRFLOW_URL = airflow.url.href;
process.env.APCN_AIRFLOW_TOKEN = "secret";
const { admin } = await import("./index");
const options = {
  baseURL: "http://127.0.0.1/api/auth",
  secret: crypto.randomUUID(),
  database: new Database(":memory:"),
  emailAndPassword: { enabled: true },
};
const ids: string[] = [];
const sessions = await createSessions(options, ids);
const result = await betterAuth(options).api.signUpEmail({
  body: {
    email: "test@example.org",
    password: crypto.randomUUID(),
    name: "Operator",
  },
  asResponse: true,
});
ids.push((await result.json()).user.id);
const cookie = result.headers.getSetCookie()[0]!.split(";")[0];
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(request) {
    request.headers.set("cookie", cookie);
    if (request.headers.get("origin") === new URL(request.url).origin)
      request.headers.set("origin", options.baseURL.split("/api")[0]!);
    return admin(request, sessions);
  },
});
console.log(server.url.href);
