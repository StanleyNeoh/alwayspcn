import { SQL } from "bun";
import type { Handler } from "../handlers";

const sql = process.env.PCN_DATABASE_URL
  ? new SQL(process.env.PCN_DATABASE_URL)
  : undefined;

export const pcnPaths: Handler = {
  id: "pcn",
  plugin: "pcn-overlay",
  dataset: "pcn",
  async get(params) {
    const bounds = params.get("bbox")?.split(",").map(Number) ?? [];
    const [west, south, east, north] = bounds;
    if (
      bounds.length !== 4 ||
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
