import { connectedVersion, singaporePlanner } from "./variant";
import { decodeGraph, type Graph } from "./graph";

export type Read = (
  params: URLSearchParams,
  signal: AbortSignal,
  body?: unknown,
) => Promise<Response>;
const version = connectedVersion();
const key = version ? "alwayspcn.routing.osm.v1" : "alwayspcn.routing.v1";
function forget() {
  try {
    localStorage.removeItem(key);
  } catch {}
}

// Public graph only. No trip coordinates are persisted or included in GET.
let inMemory: Graph | undefined;
async function nationalGraph(
  read: Read,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  if (!version) throw Error("No Singapore graph configured");
  const key = "./api/graph?version=" + version;
  const cache = await globalThis.caches
    ?.open("alwayspcn.singapore.v1")
    .catch(() => undefined);
  async function clear() {
    inMemory = undefined;
    await cache?.delete(key).catch(() => {});
  }
  async function verify(raw: string) {
    const graph = await decodeGraph(raw);
    if (graph.version !== version || graph.source.id !== "singapore")
      throw Error("Graph changed. Reload the map.");
    return graph;
  }
  if (!inMemory && cache) {
    const saved = await cache.match(key).catch(() => undefined);
    if (saved) {
      progress("Checking saved Singapore graph…");
      try {
        inMemory = await verify(await saved.text());
      } catch {
        await clear();
      }
    }
  }
  if (inMemory && !(Date.parse(inMemory.expires) > Date.now())) await clear();
  signal.throwIfAborted();
  const query = new URLSearchParams({ compress: "gzip" });
  const local = inMemory;
  if (local) query.set("known", version);
  progress(
    local ? "Checking for map updates…" : "Downloading Singapore graph…",
  );
  const response = await read(query, signal).catch((e) => {
    signal.throwIfAborted();
    if (!(e instanceof TypeError)) throw e;
    return null;
  });
  signal.throwIfAborted();
  if (local && (!response || response.status === 204))
    return { graph: local, cached: !response };
  if (!response || !response.ok || !response.body) {
    if (response) await clear();
    throw Error("Graph unavailable. Reconnect and calculate again.");
  }
  const raw = await download(response, signal, progress);
  progress("Checking Singapore graph…");
  let graph;
  try {
    graph = await verify(raw);
  } catch (e) {
    await clear();
    throw e;
  }
  signal.throwIfAborted();
  inMemory = graph;
  await cache?.put(key, new Response(raw)).catch(() => {});
  return { graph, cached: false };
}

export async function load(
  read: Read,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  if (singaporePlanner()) return nationalGraph(read, signal, progress);
  let raw = "",
    cached = false;
  progress("Downloading routing graph…");
  const response = await read(new URLSearchParams(), signal).catch((error) => {
    signal.throwIfAborted();
    if (error instanceof TypeError) return null;
    throw error;
  });
  if (response) {
    if (!response.ok || !response.body) {
      forget();
      throw new Error("Graph unavailable. Please try again later.");
    }
    raw = await download(response, signal, progress);
  } else {
    signal.throwIfAborted();
    try {
      raw = localStorage.getItem(key) ?? "";
    } catch {
      raw = "";
    }
    if (!raw)
      throw new Error("Graph unavailable. Reconnect and calculate again.");
    cached = true;
  }
  progress("Checking routing graph…");
  signal.throwIfAborted();
  try {
    const graph = await decodeGraph(raw);
    if (version && graph.version !== version)
      throw Error("Trial graph changed");
    signal.throwIfAborted();
    if (!cached) {
      try {
        localStorage.setItem(key, raw);
      } catch {
        /* Storage is optional. */
      }
    }
    return { graph, cached };
  } catch {
    signal.throwIfAborted();
    forget();
    throw new Error("Graph damaged or expired. Reconnect and calculate again.");
  }
}

async function download(
  response: Response,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  let raw = "";
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    progress("Downloaded " + bytes.toLocaleString() + " bytes");
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  return raw;
}
