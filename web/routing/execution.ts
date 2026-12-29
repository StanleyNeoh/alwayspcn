import { routeRejection } from "./unreachable";
import { connectedVersion, singaporePlanner } from "./variant";
import { onDevice } from "./device";
import { load, type Read } from "./load";
import { alternatives, type Request } from "./solve";
import type { Graph } from "./graph";

const key = "alwayspcn.routing.server";
export function consent() {
  try {
    return localStorage.getItem(key) === "yes";
  } catch {
    return false;
  }
}
export function optIn(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(key, "yes");
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
const marker = "alwayspcn.routing.pending";
export function interrupted() {
  try {
    return !!localStorage.getItem(marker);
  } catch {
    return false;
  }
}
export function dismiss() {
  try {
    localStorage.removeItem(marker);
  } catch {}
}
export type Calculation = {
  routes: ReturnType<typeof alternatives>;
  cached: boolean;
  pinned?: Graph;
  graph: Pick<Graph, "version" | "source" | "warning">;
};
export async function execute(
  read: Read,
  input: Request,
  signal: AbortSignal,
  progress: (message: string) => void,
  server: boolean,
): Promise<Calculation> {
  signal.throwIfAborted();
  if (!server) {
    const token = crypto.randomUUID();
    try {
      localStorage.setItem(marker, token);
    } catch {}
    try {
      if (
        singaporePlanner() &&
        typeof Worker !== "undefined" &&
        typeof document !== "undefined"
      )
        return await onDevice(read, input, signal, progress);
      const { graph, cached } = await load(read, signal, progress);
      signal.throwIfAborted();
      return {
        graph,
        pinned: graph,
        cached,
        routes: alternatives(graph, input),
      };
    } finally {
      try {
        if (localStorage.getItem(marker) === token) dismiss();
      } catch {}
    }
  }
  if (!consent())
    throw Error("Server permission changed. Check routing settings.");
  progress("Calculating on server…");
  const response = await read(new URLSearchParams(), signal, {
    ...input,
    serverConsent: true,
  }).catch(() => null);
  signal.throwIfAborted();
  if (response?.status === 422)
    throw await routeRejection(response, (input.waypoints?.length ?? 0) + 1);
  const result = response?.ok
    ? ((await response.json().catch(() => null)) as Calculation | null)
    : null;
  if (!result?.routes?.length)
    throw Error(
      "Server unavailable. Reconnect and retry or turn off server calculation.",
    );
  const expected = connectedVersion();
  if (
    expected === "current"
      ? result.graph.source.id !== "singapore"
      : expected && result.graph.version !== expected
  )
    throw Error("Trial graph changed. Reload and try again.");
  return { graph: result.graph, cached: result.cached, routes: result.routes };
}
