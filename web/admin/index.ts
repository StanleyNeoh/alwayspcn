import { Pool } from "pg";
import { registry } from "./registry";
import type { createSessions } from "../auth";

import { lastAction, recover, state } from "./recovery";
function registryPool(uri?: string) {
  if (!uri || !URL.canParse(uri)) return;
  const db = new URL(uri);
  const socket = db.searchParams.get("path");
  if (socket?.startsWith("/")) db.searchParams.set("host", socket);
  return new Pool({ connectionString: db.href });
}
const database = registryPool(
  process.env.APCN_REGISTRY_DATABASE_URL ?? process.env.PCN_DATABASE_URL,
);
const writer = registryPool(process.env.APCN_RECOVERY_DATABASE_URL);

export function admin(
  request: Request,
  sessions: Awaited<ReturnType<typeof createSessions>>,
) {
  return sessions.protect(request, "admin", async ({ id }) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/admin/recovery" && request.method === "POST") {
      try {
        if (writer) return await recover(request, id, writer);
      } catch {}
      return new Response(null, { status: 503 });
    }
    if (request.method !== "GET") return new Response(null, { status: 405 });
    if (pathname === "/api/admin/airflow" && writer) {
      try {
        return Response.json(await state());
      } catch {
        return new Response(null, { status: 503 });
      }
    }
    if (pathname === "/admin")
      return new Response(Bun.file("admin/index.html"));
    if (pathname === "/api/admin/datasets") {
      try {
        if (database)
          return Response.json({
            ...(await registry(database)),
            recovery: !!writer,
            lastAction: await lastAction(writer).catch(() => undefined),
          });
      } catch {}
      return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 404 });
  });
}
