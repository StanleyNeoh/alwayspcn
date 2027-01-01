import { revalidate } from "./revalidate";
import { decodeGraph, type Graph } from "./graph";

export type Read = (
  params: URLSearchParams,
  signal: AbortSignal,
  body?: unknown,
) => Promise<Response>;
// Public graph only. No trip coordinates are persisted or included in GET.
let inMemory: Graph | undefined;
export function currentGraph() {
  if (inMemory && Date.parse(inMemory.expires) > Date.now()) return inMemory;
}
export async function load(
  read: Read,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const key = "/api/graph";
  const cache = await globalThis.caches
    ?.open("alwayspcn.singapore.v1")
    .catch(() => undefined);
  async function clear() {
    inMemory = undefined;
    await cache?.delete(key).catch(() => {});
  }
  if (!inMemory && cache) {
    const saved = await cache.match(key).catch(() => undefined);
    if (saved) {
      progress("Checking saved Singapore graph…");
      try {
        inMemory = await decodeGraph(await saved.text());
      } catch {
        await clear();
      }
    }
  }
  if (inMemory && !(Date.parse(inMemory.expires) > Date.now())) await clear();
  signal.throwIfAborted();
  progress(
    inMemory ? "Checking for map updates…" : "Downloading Singapore graph…",
  );
  const { response, reuse } = await revalidate(read, signal, inMemory);
  if (reuse) return { graph: reuse, cached: !response };
  if (!response || !response.ok || !response.body) {
    if (response) await clear();
    throw Error("Graph unavailable. Reconnect and calculate again.");
  }
  const raw = await download(response, signal, progress);
  progress("Checking Singapore graph…");
  let graph;
  try {
    graph = await decodeGraph(raw);
  } catch (e) {
    await clear();
    throw e;
  }
  signal.throwIfAborted();
  inMemory = graph;
  await cache?.put(key, new Response(raw)).catch(() => {});
  return { graph, cached: false };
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
    signal.throwIfAborted();
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    progress("Downloaded " + bytes.toLocaleString() + " bytes");
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  return raw;
}
