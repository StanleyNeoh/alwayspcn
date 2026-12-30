import { routeRejection } from "./unreachable";
import { onDevice } from "./device";
import type { Read } from "./load";
import type { alternatives, Request } from "./solve";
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
      return await onDevice(read, input, signal, progress);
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
  if (result.graph?.source?.id !== "singapore")
    throw Error("Invalid server graph.");
  return { graph: result.graph, cached: result.cached, routes: result.routes };
}
