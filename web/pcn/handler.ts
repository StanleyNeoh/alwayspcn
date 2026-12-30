import { osmFile, paths } from "./files";
import type { Handler } from "../handlers";

export const pcnPaths: Handler = {
  id: "pcn",
  plugin: "pcn-overlay",
  dataset: "pcn",
  async get(params) {
    if (params.has("catalog") || params.has("download")) {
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
  },
};
