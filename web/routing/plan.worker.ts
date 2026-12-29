// Keep the Singapore arrays, cache validation and path searches off the UI thread.
// The host still mediates every graph GET through the plugin's authorized reader.
import { load, type Read } from "./load";
import { alternatives, type Request } from "./solve";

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

async function run(input: Request) {
  try {
    const { graph, cached } = await load(
      read,
      new AbortController().signal,
      progress,
    );
    const { version, source, warning } = graph;
    progress("Finding routes…");
    const routes = alternatives(graph, input);
    if (Date.parse(graph.expires) <= Date.now())
      throw Error("Graph expired. Reconnect and try again.");
    postMessage({
      kind: "result",
      result: { graph: { version, source, warning }, cached, routes },
    });
  } catch (error) {
    postMessage({
      kind: "error",
      message: error instanceof Error ? error.message : "Route unavailable.",
    });
  }
}

self.onmessage = ({ data }) => {
  if (data.kind === "graph") reply?.(data);
  else if (data.kind === "plan") void run(data.input);
};
