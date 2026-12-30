import { isPenalties } from "./penalties";
import { MAX_STOPS } from "./stops";
import { UnreachablePin } from "./unreachable";
import { alternatives, type Request as RouteRequest } from "./solve";
import type { Handler } from "../handlers";
import { decodeGraph } from "./graph";
import { directory as networkDirectory, routingFile } from "../publication";

let current:
  | {
      stamp: string;
      raw: string;
      graph: Awaited<ReturnType<typeof decodeGraph>>;
      gzip: Uint8Array<ArrayBuffer>;
    }
  | undefined;

async function publication(version?: string) {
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
  if (graph.version !== file.version) throw Error("Mismatched Singapore graph");
  const result = { stamp: file.key, gzip, raw, graph };
  if (file.active) current = result;
  return result;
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
    if (version !== null && !/^[a-f0-9]{64}$/.test(version))
      return new Response(null, { status: 404 });
    try {
      const { raw, graph, gzip } = await publication(version ?? undefined);
      if (!version && params.get("known") === graph.version)
        return new Response(null, {
          status: 204,
          headers: { "Cache-Control": "no-store" },
        });
      const compressed = !version && params.get("compress") === "gzip";
      return new Response(compressed ? gzip : raw, {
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
          !isPenalties(penalties) ||
          Object.keys(input).some(
            (key) =>
              ![
                "origin",
                "destination",
                "waypoints",
                "mode",
                "penalties",
                "tolerance",
                "serverConsent",
              ].includes(key),
          ) ||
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
            download: "/api/graph?version=" + version,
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
