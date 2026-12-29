import { SQL } from "bun";
import { osmFile, paths } from "./files";
import type { Handler } from "../handlers";

const sql = process.env.PCN_DATABASE_URL
  ? new SQL(process.env.PCN_DATABASE_URL)
  : undefined;

export const pcnPaths: Handler = {
  id: "pcn",
  plugin: "pcn-overlay",
  dataset: "pcn",
  async get(params) {
    const portable =
      !sql &&
      (process.env.ALWAYSPCN_PUBLIC_GRAPH === "current" ||
        !!process.env.APCN_NETWORK_DIR);
    if (portable && (params.has("catalog") || params.has("download"))) {
      try {
        return osmFile(params);
      } catch {
        return new Response(null, { status: 503 });
      }
    }
    const parts = params.get("bbox")?.split(",") ?? [];
    const bounds = parts.map(Number);
    const [west, south, east, north] = bounds;
    if (
      bounds.length !== 4 ||
      parts.some((part) => !part.trim()) ||
      params.getAll("bbox").length !== 1 ||
      !(
        103.5 <= west &&
        west < east &&
        east <= 104.15 &&
        1.1 <= south &&
        south < north &&
        north <= 1.55
      )
    )
      return new Response(null, { status: 400 });
    if (portable) {
      let filter: string[] | undefined;
      if (params.has("groups")) {
        try {
          const raw = params.get("groups")!;
          if (raw.length > 1500) throw Error();
          const selection = JSON.parse(raw);
          if (
            !Array.isArray(selection) ||
            selection.length > 64 ||
            !selection.every((x) => typeof x === "string" && x.length <= 40)
          )
            throw Error();
          filter = selection;
        } catch {
          return new Response(null, { status: 400 });
        }
      }
      try {
        return paths(bounds, params.get("compress") === "gzip", filter);
      } catch {
        return new Response(null, { status: 503 });
      }
    }
    const tolerance = Math.max(east - west, north - south) / 3000;
    if (sql) {
      try {
        const [row] =
          await sql`select pcn_paths(${west},${south},${east},${north},${tolerance}) as data`;
        if (row.data?.metadata.schema === "pcn.v1")
          return Response.json(row.data, {
            headers: { "Cache-Control": "no-store" },
          });
      } catch {}
    }
    return new Response(null, { status: 503 });
  },
};
