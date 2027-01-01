// Keep the Singapore arrays, cache validation and path searches off the UI thread.
// The host still mediates every graph GET through the plugin's authorized reader.
import { currentGraph, load, type Read } from "./load";
import { alternatives, solve } from "./solve";
import { localStreets } from "./local-streets";
import { UnreachablePin } from "./unreachable";
import type { DeviceJob } from "./device";

let reply:
  | ((value: { status: number; bytes?: ArrayBuffer }) => void)
  | undefined;
const read: Read = (query) =>
  new Promise((resolve, reject) => {
    reply = ({ status, bytes }) => {
      reply = undefined;
      if (!status) reject(new TypeError("Offline"));
      else resolve(new Response(bytes ?? null, { status }));
    };
    postMessage({ kind: "read", query: query.toString() });
  });
const progress = (message: string) =>
  postMessage({ kind: "progress", message });

async function run(job: DeviceJob) {
  if (job.kind === "streets" || job.kind === "reroute") {
    const graph = currentGraph();
    if (!graph) throw Error("Map expired. Plan a new route.");
    if (job.kind === "streets")
      return localStreets(graph.compact, job.bounds, job.zoom);
    try {
      const route = solve(graph, job.input);
      if (!currentGraph()) throw Error("Map expired. Plan a new route.");
      return route;
    } catch (error) {
      if (error instanceof UnreachablePin && error.index === 0)
        throw Error(
          "No mapped path within 250 m. Move closer to a path and try again.",
        );
      throw error;
    }
  }
  const existing = currentGraph();
  if (job.kind === "prepare" && existing && existing.version === job.version)
    return existing.expires;
  const { graph, cached } = await load(
    read,
    new AbortController().signal,
    progress,
  );
  if (job.kind === "prepare") {
    if (graph.version !== job.version)
      throw Error("Map updated. Plan a new route.");
    return graph.expires;
  }
  const { version, source, warning } = graph;
  progress("Finding routes…");
  const routes = alternatives(graph, job.input);
  if (!currentGraph()) throw Error("Graph expired. Reconnect and try again.");
  return { graph: { version, source, warning }, cached, routes };
}

self.onmessage = ({ data }) => {
  if (data.kind === "graph") reply?.(data);
  else
    run(data).then(
      (result) => postMessage({ kind: "result", result }),
      (error) =>
        postMessage({
          kind: "error",
          message:
            error instanceof Error ? error.message : "Route unavailable.",
        }),
    );
};
