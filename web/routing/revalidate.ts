import type { Graph } from "./graph";
import type { Read } from "./load";

export async function revalidate(
  read: Read,
  signal: AbortSignal,
  compress: boolean,
  local?: Graph,
) {
  const query = new URLSearchParams();
  if (compress) query.set("compress", "gzip");
  if (local && Date.parse(local.expires) > Date.now())
    query.set("known", local.version);
  const response = await read(query, signal).catch((error) => {
    if (signal.aborted || !(error instanceof TypeError)) throw error;
    return null;
  });
  if (signal.aborted) throw signal.reason ?? Error("Cancelled");
  // Even an unchanged graph can expire while waiting for the network.
  const reuse =
    local && (!response || response.status === 204) &&
    Date.parse(local.expires) > Date.now()
      ? local
      : undefined;
  return { response, reuse };
}
