import { decodeGraph } from "../web/routing/graph";
import type { Read } from "../web/routing/load";
import { alternatives, type Request } from "../web/routing/solve";

export function routing(
  read: Read,
  hash: (input: string) => Promise<string>,
  consent = async () => false,
) {
  return async (input: Request, signal: AbortSignal, server = false) => {
    if (server) {
      if (!(await consent())) throw Error("Server permission revoked");
      const response = await read(new URLSearchParams(), signal, {
        ...input,
        serverConsent: true,
      });
      if (!response.ok) throw Error("Server rejected route or unavailable");
      const { routes } = await response.json();
      if (!routes?.length) throw Error("Server returned no routes");
      return routes as ReturnType<typeof alternatives>;
    }
    const data = await read(new URLSearchParams(), signal);
    if (!data.ok) throw Error("Routing data unavailable");
    const graph = await decodeGraph(await data.text(), hash);
    if (signal.aborted) throw Error("Cancelled");
    return alternatives(graph, input);
  };
}
