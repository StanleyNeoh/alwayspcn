import { SQL } from "bun";
import type { Handler } from "../handlers";
import { decodeGraph } from "./graph";

const sql = process.env.PCN_DATABASE_URL
  ? new SQL(process.env.PCN_DATABASE_URL)
  : undefined;

async function publication() {
  if (!sql) throw new Error("No publication database");
  const [row] = await sql`select routing_graph() as data`;
  if (!row.data) throw new Error("Graph unavailable");
  const raw = JSON.stringify(row.data);
  return { raw, graph: await decodeGraph(raw) };
}

export async function serverGraph() {
  return (await publication()).graph;
}

export const graphHandler: Handler = {
  id: "graph",
  plugin: "routing",
  dataset: "graph",
  async get() {
    try {
      const { raw } = await publication();
      return new Response(raw, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};
