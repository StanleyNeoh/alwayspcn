import { routeRejection } from "../web/routing/unreachable";
import { decodeGraph, type Graph } from "../web/routing/graph";
import type { Read } from "../web/routing/load";
import { alternatives, type Request } from "../web/routing/solve";

export interface Cache {
  get(): string | undefined;
  put(raw: string): void;
  clear(): void;
}
export interface Publication {
  graph?: Graph;
  cached: boolean;
  source: Graph["source"];
}
export function routing(
  read: Read,
  hash: (input: string) => Promise<string>,
  consent = async () => false,
  cache?: Cache,
  expectedVersion?: string,
) {
  let saved: Graph | undefined;
  return async (
    input: Request,
    signal: AbortSignal,
    server = false,
    describe?: (publication: Publication) => void,
  ) => {
    if (server) {
      if (!(await consent())) throw Error("Server permission revoked");
      const response = await read(new URLSearchParams(), signal, {
        ...input,
        serverConsent: true,
      });
      if (response.status === 422)
        throw await routeRejection(
          response,
          (input.waypoints?.length ?? 0) + 1,
        );
      if (!response.ok) throw Error("Server rejected route or unavailable");
      const { routes, graph } = await response.json();
      if (expectedVersion && graph.version !== expectedVersion)
        throw Error("Different graph version");
      if (!routes?.length) throw Error("Server returned no routes");
      describe?.({ cached: false, source: graph.source });
      return routes as ReturnType<typeof alternatives>;
    }
    const query = new URLSearchParams();
    if (expectedVersion) query.set("compress", "gzip");
    if (saved && Date.parse(saved.expires) <= Date.now()) saved = undefined;
    const local = saved;
    if (local) query.set("known", local.version);
    const data = await read(query, signal).catch((error) => {
      if (signal.aborted || !(error instanceof TypeError)) throw error;
      return null;
    });
    if (signal.aborted) throw Error("Cancelled");
    if (local && (!data || data.status === 204)) {
      describe?.({ cached: !data, source: local.source, graph: local });
      return alternatives(local, input);
    }
    let raw: string | undefined;
    let graph: Graph;
    try {
      if (data && !data.ok) throw Error("Routing data unavailable");
      raw = data ? await data.text() : cache?.get();
      if (!raw) throw Error("No saved graph. Reconnect and try again.");
      graph = await decodeGraph(raw, hash);
      if (expectedVersion && graph.version !== expectedVersion)
        throw Error("Different graph version");
    } catch (error) {
      if (!signal.aborted) {
        saved = undefined;
        cache?.clear();
      }
      throw error;
    }
    if (signal.aborted) throw Error("Cancelled");
    if (data) cache?.put(raw);
    if (expectedVersion) saved = graph;
    describe?.({ cached: !data, source: graph.source, graph });
    return alternatives(graph, input);
  };
}
