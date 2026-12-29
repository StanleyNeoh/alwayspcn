import { classifiedNetwork, isPenalties } from "./penalties";
import { MAX_STOPS } from "./stops";
import { UnreachablePin } from "./unreachable";
import { alternatives, type Request as RouteRequest } from "./solve";
import { SQL } from "bun";
import type { Handler } from "../handlers";
import { decodeGraph } from "./graph";
import { directory as networkDirectory, routingFile } from "../publication";

const sql = process.env.PCN_DATABASE_URL
  ? new SQL(process.env.PCN_DATABASE_URL)
  : undefined;

const connected = process.env.ALWAYSPCN_PUBLIC_GRAPH;
const national = process.env.ALWAYSPCN_PUBLIC_AREA === "singapore";
let current:
  | {
      stamp: number | string;
      raw: string;
      graph: Awaited<ReturnType<typeof decodeGraph>>;
      gzip?: Uint8Array<ArrayBuffer>;
    }
  | undefined;

async function publication(version = connected) {
  if (connected === "current" && national) {
    const file = routingFile(networkDirectory(), version);
    if (
      current?.stamp === file.key &&
      current.graph.version === file.version &&
      Date.parse(current.graph.expires) > Date.now()
    )
      return current;
    const gzip = file.read();
    const raw = new TextDecoder().decode(Bun.gunzipSync(gzip));
    const graph = await decodeGraph(raw);
    if (
      graph.version !== file.version ||
      !classifiedNetwork(graph) ||
      graph.source.licence !== "ODbL 1.0"
    )
      throw Error("Mismatched Singapore graph");
    const result = { stamp: file.key, gzip, raw, graph };
    if (file.active) current = result;
    return result;
  }
  if (connected) {
    const directory = process.env.APCN_GRAPH_DIRECTORY;
    if (!directory || !version || !/^[a-f0-9]{64}$/.test(version))
      throw Error("Invalid trial version");
    const file = Bun.file(directory + "/" + version + ".json");
    const stamp = file.lastModified;
    if (
      national &&
      current &&
      current.graph.version === version &&
      current.stamp === stamp &&
      Date.parse(current.graph.expires) > Date.now() &&
      (await file.exists())
    )
      return current;
    const raw = await file.text();
    const graph = await decodeGraph(raw);
    if (
      graph.version !== version ||
      !["northeast-shared", "singapore"].includes(graph.source.id ?? "") ||
      (version === connected &&
        national !== (graph.source.id === "singapore")) ||
      graph.source.licence !== "ODbL 1.0"
    )
      throw Error("Unexpected trial publication");
    if (national && version === connected) current = { stamp, raw, graph };
    return { raw, graph };
  }
  if (!sql) throw new Error("No publication database");
  const [row] = await sql`select routing_graph() as data`;
  if (!row.data) throw new Error("Graph unavailable");
  const raw = JSON.stringify(row.data);
  return { raw, graph: await decodeGraph(raw) };
}

export async function serverGraph() {
  return (await publication()).graph;
}

export const graphHandler: Handler = {
  ...routingHandler(serverGraph),
  id: "graph",
  plugin: "routing",
  dataset: "graph",
  async get(params) {
    const version = params.get("version");
    if (version !== null && (!connected || !/^[a-f0-9]{64}$/.test(version)))
      return new Response(null, { status: 404 });
    try {
      const { raw, graph } = await publication(version ?? connected);
      if (!version && national && params.get("known") === graph.version)
        return new Response(null, {
          status: 204,
          headers: { "Cache-Control": "no-store" },
        });
      const compressed =
        national &&
        !version &&
        params.get("compress") === "gzip" &&
        current?.graph.version === graph.version &&
        current;
      if (compressed) compressed.gzip ??= Bun.gzipSync(raw);
      return new Response(compressed ? compressed.gzip : raw, {
        headers: {
          "Content-Type": "application/json",
          ...(compressed ? { "Content-Encoding": "gzip" } : {}),
          "Cache-Control": "no-store",
          ...(version
            ? {
                "Content-Disposition":
                  'attachment; filename="alwayspcn-' + version + '.json"',
              }
            : {}),
        },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};

export function routingHandler(loadGraph: typeof serverGraph) {
  return {
    async post(request: Request) {
      if (
        request.headers.get("content-type") !== "application/json" ||
        Number(request.headers.get("content-length") ?? 0) > 16384
      )
        return new Response(null, { status: 400 });
      let input: RouteRequest;
      try {
        input = (await request.json()) as RouteRequest;
        if (!("serverConsent" in input) || input.serverConsent !== true)
          return new Response(null, { status: 403 });
        const {
          origin,
          destination,
          waypoints = [],
          mode,
          weights = {},
          penalties,
          tolerance = 0,
        } = input;
        if (
          !Array.isArray(waypoints) ||
          waypoints.length > MAX_STOPS - 2 ||
          ![origin, ...waypoints, destination].every(
            (p) =>
              Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
          ) ||
          (mode !== "walking" && mode !== "cycling") ||
          weights === null ||
          typeof weights !== "object" ||
          Array.isArray(weights) ||
          !Object.values(weights).every(Number.isFinite) ||
          (penalties !== undefined &&
            (!isPenalties(penalties) || Object.keys(weights).length > 0)) ||
          !Number.isFinite(tolerance) ||
          tolerance < 0 ||
          tolerance > 100
        )
          throw Error();
      } catch {
        return new Response(null, { status: 400 });
      }
      const graph = await loadGraph().catch(() => null);
      if (!graph) return new Response(null, { status: 503 });
      try {
        const { source, warning, version } = graph;
        return Response.json({
          graph: {
            source,
            warning,
            version,
            ...(source.id === "northeast-shared" || source.id === "singapore"
              ? { download: "./api/graph?version=" + version }
              : {}),
          },
          routes: alternatives(graph, input),
          cached: false,
        });
      } catch (error) {
        if (error instanceof UnreachablePin)
          return Response.json(
            { unreachablePin: error.index },
            { status: 422 },
          );
        return new Response(null, { status: 422 });
      }
    },
  };
}
