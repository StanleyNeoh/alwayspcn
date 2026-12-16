import { connectedVersion } from "./variant";
import { decodeGraph } from "./graph";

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

export async function load(
  read: Read,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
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
    const reader = response.body.getReader();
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
