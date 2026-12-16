import { alternatives, type Request as RouteRequest } from "./solve";
import { SQL } from "bun";
import type { Handler } from "../handlers";
import { decodeGraph } from "./graph";

const sql = process.env.PCN_DATABASE_URL
  ? new SQL(process.env.PCN_DATABASE_URL)
  : undefined;

const connected = process.env.ALWAYSPCN_PUBLIC_GRAPH;
async function publication(version = connected) {
  if (connected) {
    const directory = process.env.APCN_GRAPH_DIRECTORY;
    if (!directory || !version || !/^[a-f0-9]{64}$/.test(version))
      throw Error("Invalid trial version");
    const raw = await Bun.file(directory + "/" + version + ".json").text();
    const graph = await decodeGraph(raw);
    if (
      graph.version !== version ||
      graph.source.id !== "northeast-shared" ||
      graph.source.licence !== "ODbL 1.0"
    )
      throw Error("Unexpected trial publication");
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
      const { raw } = await publication(version ?? connected);
      return new Response(raw, {
        headers: {
          "Content-Type": "application/json",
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
          tolerance = 0,
        } = input;
        if (
          !Array.isArray(waypoints) ||
          waypoints.length > 32 ||
          ![origin, ...waypoints, destination].every(
            (p) =>
              Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
          ) ||
          (mode !== "walking" && mode !== "cycling") ||
          typeof weights !== "object" ||
          Array.isArray(weights) ||
          !Object.values(weights).every(Number.isFinite) ||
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
            ...(source.id === "northeast-shared"
              ? { download: "./api/graph?version=" + version }
              : {}),
          },
          routes: alternatives(graph, input),
          cached: false,
        });
      } catch {
        return new Response(null, { status: 422 });
      }
    },
  };
}
