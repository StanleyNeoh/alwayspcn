import { Pool } from "pg";
import { sessions } from "./sessions";
import { catalog, resources } from "./catalog";
import { registry, type Change } from "./registry";
import type { Flags } from "./plugins";

const flags: Flags = {};
const db =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? new Pool({ connectionString: process.env.APCN_AUTH_DATABASE_URL, max: 1 })
    : undefined;
if (db) {
  await db.query(
    "CREATE TABLE IF NOT EXISTS plugin_audit (seq BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), actor TEXT NOT NULL, plugin TEXT NOT NULL, changes JSONB NOT NULL)",
  );
  const { rows } = await db.query(
    "SELECT plugin, changes FROM plugin_audit ORDER BY seq",
  );
  for (const { plugin, changes } of rows)
    flags[plugin] = { ...flags[plugin], ...changes };
}
async function audit({ actor, id, ...changes }: Change) {
  if (!db) throw Error("Admin storage unavailable");
  await db.query(
    "INSERT INTO plugin_audit(actor,plugin,changes) VALUES ($1,$2,$3)",
    [actor, id, changes],
  );
}
export const availability = registry(catalog, resources, flags, audit);
export function pluginSettings(
  request: Request,
  publish: (data: string) => void,
) {
  if (request.method === "POST")
    return sessions.protect(request, "admin", async (user) => {
      const response = await availability.change(
        user.id,
        await request.json().catch(() => null),
      );
      if (response.ok) publish(JSON.stringify(flags));
      return response;
    });
  if (request.method !== "GET") return new Response(null, { status: 405 });
  return Response.json(flags, { headers: { "Cache-Control": "no-store" } });
}
