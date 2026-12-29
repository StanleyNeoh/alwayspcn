export type Mode = "walking" | "cycling";
export interface Graph {
  version: string;
  schema: "routing.v1";
  // Longitude/latitude pairs and [from, to, metres, access flags, OSM way ID].
  // Bits 0–5 retain access, PCN and dismount. Bits 6+ index pathTypes.
  compact?: { xy: number[]; links: number[]; pathTypes?: string[] };
  nodes: Record<string, [number, number]>;
  edges: {
    from: string;
    to: string;
    metres: number;
    modes: Mode[];
    attributes?: Record<string, boolean | null>;
  }[];
  source: {
    id?: string;
    attribution: string;
    sourceUrl: string;
    licence: string;
    licenceUrl: string;
    accessed: string;
    version: string;
  };
  warning: string;
  expires: string;
  attributes?: {
    schema: "pcn.v1";
    pcn: boolean | null;
    shelter?: boolean | null;
  };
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
  if ((await hash(payload)) !== version)
    throw new Error("Graph integrity check failed");
  const graph = JSON.parse(payload);
  if (
    graph.schema !== "routing.v1" ||
    !(Date.parse(graph.expires) > Date.now())
  )
    throw new Error("Graph incompatible or expired");
  if (graph.attributes?.schema !== "pcn.v1") delete graph.attributes;
  return { ...graph, version };
}
