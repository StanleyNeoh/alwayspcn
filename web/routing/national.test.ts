import { expect, test } from "bun:test";
import { decodeGraph } from "./graph";

const singapore = process.env.ALWAYSPCN_PUBLIC_AREA === "singapore";
const current = process.env.ALWAYSPCN_PUBLIC_GRAPH === "current";
const version = current
  ? (await import("../publication")).publication().sources.routing.graph
      ?.version
  : process.env.ALWAYSPCN_PUBLIC_GRAPH;
test.skipIf(!singapore)(
  "national publication transfers compressed, revalidates the pinned version and offers the complete attributed download",
  async () => {
    const { graphHandler } = await import("./handler");
    const response = await graphHandler.get(
      new URLSearchParams({ compress: "gzip" }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Encoding")).toBe("gzip");
    const raw = new TextDecoder().decode(
      Bun.gunzipSync(new Uint8Array(await response.arrayBuffer())),
    );
    const graph = await decodeGraph(raw);
    expect(graph.source.id).toBe("singapore");
    expect(graph.version).toBe(version!);
    const cached = await graphHandler.get(
      new URLSearchParams({ known: version! }),
    );
    expect(cached.status).toBe(204);
    const download = await graphHandler.get(
      new URLSearchParams({ version: version! }),
    );
    expect((await download.text()) === raw).toBe(true);
    expect(download.headers.get("Content-Disposition")).toContain(version!);
  },
);

test.skipIf(!singapore)(
  "revalidate the public download without sending points, discard it when withdrawn",
  async () => {
    const { load } = await import("./load");
    const raw = current
      ? await (
          await (
            await import("./handler")
          ).graphHandler.get(new URLSearchParams({ version: version! }))
        ).text()
      : await Bun.file(
          process.env.APCN_GRAPH_DIRECTORY + "/" + version + ".json",
        ).text();
    const signal = new AbortController().signal;
    const calls: string[] = [];
    const read = async (query: URLSearchParams) => {
      calls.push(query.toString());
      if (calls.length === 3) return new Response(null, { status: 503 });
      if (calls.length > 3) throw TypeError("offline");
      return query.has("known")
        ? new Response(null, { status: 204 })
        : new Response(raw);
    };
    const calculate = () => load(read, signal, () => {});
    expect((await calculate()).graph.version).toBe(version!);
    expect((await calculate()).graph.version).toBe(version!);
    expect(calls).toEqual(["compress=gzip", "compress=gzip&known=" + version]);
    await expect(calculate()).rejects.toThrow("unavailable");
    await expect(calculate()).rejects.toThrow("unavailable");
  },
);
