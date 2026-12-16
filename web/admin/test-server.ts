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
if (PGHOST?.startsWith("/")) db.searchParams.set("path", PGHOST);
else db.hostname = PGHOST ?? "localhost";
process.env.APCN_REGISTRY_DATABASE_URL = db.href;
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
    return admin(request, sessions);
  },
});
console.log(server.url.href);
