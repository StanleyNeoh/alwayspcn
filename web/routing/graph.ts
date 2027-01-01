import { classifiedNetwork } from "./penalties";

export type Mode = "walking" | "cycling";
export interface Graph {
  version: string;
  schema: "routing.v1";
  // Longitude/latitude pairs and [from, to, metres, access flags, OSM way ID].
  // Bits 0–5 retain access, PCN and dismount. Bits 6+ index pathTypes.
  compact: {
    xy: number[];
    links: number[];
    pathTypes: string[];
    /** OSM way names, absent in older downloaded graphs. */
    names?: Record<number, string>;
  };
  source: {
    id: "singapore";
    attribution: string;
    sourceUrl: string;
    licence: string;
    licenceUrl: string;
    accessed: string;
    version: string;
  };
  warning: string;
  expires: string;
}

async function sha256(payload: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(payload),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

export async function decodeGraph(raw: string, hash = sha256): Promise<Graph> {
  const { version, payload } = JSON.parse(raw);
  if (typeof payload !== "string" || (await hash(payload)) !== version)
    throw new Error("Graph integrity check failed");
  const graph = JSON.parse(payload);
  if (
    graph?.schema !== "routing.v1" ||
    !classifiedNetwork(graph) ||
    graph.source.licence !== "ODbL 1.0" ||
    !Array.isArray(graph.compact.xy) ||
    !graph.compact.xy.length ||
    graph.compact.xy.length % 2 !== 0 ||
    !Array.isArray(graph.compact.links) ||
    !graph.compact.links.length ||
    graph.compact.links.length % 5 !== 0 ||
    !(Date.parse(graph.expires) > Date.now())
  )
    throw new Error("Invalid or expired Singapore graph");
  return { ...graph, version };
}
