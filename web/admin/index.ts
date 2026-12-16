import { Pool } from "pg";
import { registry } from "./registry";
import type { createSessions } from "../auth";

function registryPool() {
  const uri =
    process.env.APCN_REGISTRY_DATABASE_URL ?? process.env.PCN_DATABASE_URL;
  if (!uri || !URL.canParse(uri)) return;
  const db = new URL(uri);
  const socket = db.searchParams.get("path");
  if (socket?.startsWith("/")) db.searchParams.set("host", socket);
  return new Pool({ connectionString: db.href });
}
const database = registryPool();

export function admin(
  request: Request,
  sessions: Awaited<ReturnType<typeof createSessions>>,
) {
  return sessions.protect(request, "admin", async () => {
    if (request.method !== "GET") return new Response(null, { status: 405 });
    const { pathname } = new URL(request.url);
    if (pathname === "/admin")
      return new Response(Bun.file("admin/index.html"));
    if (pathname === "/api/admin/datasets") {
      try {
        if (database) return Response.json(await registry(database));
      } catch {}
      return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 404 });
  });
}
