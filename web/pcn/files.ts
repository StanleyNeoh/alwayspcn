import { Database } from "bun:sqlite";
import {
  artifact,
  directory,
  freshness,
  publication,
  type Source,
} from "../publication";

const databases = new Map<string, { key: string; db: Database }>();

function index(root: string, id: string, name: string) {
  const file = artifact(root, name);
  const last = databases.get(id);
  if (last?.key === file.key) return last.db;
  const db = Database.deserialize(Bun.gunzipSync(file.read()), true);
  db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON");
  last?.db.close();
  databases.set(id, { key: file.key, db });
  return db;
}

function visible(source: Source) {
  const {
    attribution,
    sourceUrl,
    licence,
    licenceUrl,
    accessed,
    modified,
    checked,
    counts,
  } = source;
  return {
    attribution,
    sourceUrl,
    licence,
    licenceUrl,
    accessed,
    modified,
    checked,
    counts,
    freshness: freshness(source),
  };
}

const noCache = { "Cache-Control": "no-store" };

export function osmFile(query: URLSearchParams) {
  const root = directory();
  const source = publication(root).sources.osm;
  if (!source || !source.places || freshness(source) === "expired")
    return new Response(null, { status: 503 });
  const places = query.get("catalog") === "places";
  if (!places && query.get("download") !== "roads")
    return new Response(null, { status: 400 });
  const body = artifact(root, places ? source.places : source.file).read();
  return new Response(body, {
    headers: {
      ...noCache,
      ...(places
        ? { "Content-Type": "application/json", "Content-Encoding": "gzip" }
        : {
            "Content-Type": "application/gzip",
            "Content-Disposition":
              'attachment; filename="alwayspcn-osm-roads.sqlite.gz"',
          }),
    },
  });
}

export function paths(bounds: number[], compress: boolean, filter?: string[]) {
  const root = directory();
  const { sources, version } = publication(root);
  const [west, south, east, north] = bounds;
  const overview = Math.max(east - west, north - south) > 0.11;
  const partial = !!filter;
  const sections: string[] = [];
  const missing: string[] = [];
  const published: Record<string, ReturnType<typeof visible>> = {};
  // Draw fine-grained paths over wider indicative alignments. IDs are
  // namespaced at build time, so a single hit retains its original source.
  for (const id of [
    "osm",
    "connectors",
    "cycling",
    "loop",
    "tracks",
    "lta",
    "guide",
  ]) {
    const source = sources[id];
    if (!source) {
      if (id !== "guide") missing.push(id);
      continue;
    }
    const meta = visible(source);
    if (meta.freshness === "expired") {
      published[id] = meta;
      continue;
    }
    try {
      if (
        filter &&
        !Object.keys(source.counts).some((kind) => filter.includes(kind))
      ) {
        published[id] = meta;
        continue;
      }
      const db = index(root, id, source.file);
      const rows = db
        .query<
          { feature: string },
          (string | number)[]
        >('SELECT \'{"type":"Feature","id":\' || p.id || \',"properties":\' || p.props || ' + "',\"geometry\":' || " + (overview ? "coalesce(p.overview,p.geometry)" : "p.geometry") + " || '}' AS feature FROM bounds b JOIN paths p ON p.id=b.id " + "WHERE b.west<=? AND b.east>=? AND b.south<=? AND b.north>=?" + (overview ? " AND kind NOT IN ('park','roads','streets','service')" : "") + (partial ? " AND kind IN (SELECT value FROM json_each(?))" : ""))
        .all(
          east,
          west,
          north,
          south,
          ...(partial ? [JSON.stringify(filter)] : []),
        );
      for (const row of rows) sections.push(row.feature);
      published[id] = meta;
    } catch {
      missing.push(id);
    }
  }
  const states = Object.values(published).map((s) => s.freshness);
  if (!states.length) return new Response(null, { status: 503 });
  const metadata = {
    schema: "pcn.v1",
    version,
    sources: published,
    missing,
    overview,
    partial,
    freshness: states.every((s) => s === "expired")
      ? "expired"
      : states.every((s) => s === "fresh") && !missing.length
        ? "fresh"
        : "stale",
  };
  const json =
    '{"type":"FeatureCollection","metadata":' +
    JSON.stringify(metadata) +
    ',"features":[' +
    sections.join(",") +
    "]}";
  return new Response(compress ? Bun.gzipSync(json, { level: 1 }) : json, {
    headers: {
      ...noCache,
      "Content-Type": "application/json",
      ...(compress ? { "Content-Encoding": "gzip" } : {}),
    },
  });
}
