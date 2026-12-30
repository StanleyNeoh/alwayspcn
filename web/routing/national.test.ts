import { expect, test } from "bun:test";
import { decodeGraph } from "./graph";

import { resolve } from "node:path";
import { publication } from "../publication";
import { graphHandler } from "./handler";
import { envelope } from "./fixture";
import { load } from "./load";

test("national publication transfers compressed, revalidates the active version and offers the complete attributed download", async () => {
  const root = resolve(import.meta.dir, "../../data/singapore");
  const previous = process.env.APCN_NETWORK_DIR;
  const clock = Date.now;
  try {
    process.env.APCN_NETWORK_DIR = root;
    const routing = publication(root).sources.routing;
    Date.now = () => Date.parse(routing.checked);
    const version = routing.graph!.version;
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
    expect(graph.version).toBe(version);
    const cached = await graphHandler.get(
      new URLSearchParams({ known: version }),
    );
    expect(cached.status).toBe(204);
    const download = await graphHandler.get(
      new URLSearchParams({ version: version }),
    );
    expect((await download.text()) === raw).toBe(true);
    expect(download.headers.get("Content-Disposition")).toContain(version);
    Date.now = () => Date.parse(routing.graph!.expires);
    expect(
      (await graphHandler.get(new URLSearchParams({ known: version }))).status,
    ).toBe(503);
  } finally {
    Date.now = clock;
    if (previous === undefined) delete process.env.APCN_NETWORK_DIR;
    else process.env.APCN_NETWORK_DIR = previous;
  }
}, 30000);

test("revalidate the public download without sending points, discard it when withdrawn", async () => {
  const data = envelope();
  const raw = JSON.stringify(data);
  const { version } = data;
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
  expect((await calculate()).graph.version).toBe(version);
  expect((await calculate()).graph.version).toBe(version);
  expect(calls).toEqual(["compress=gzip", "compress=gzip&known=" + version]);
  await expect(calculate()).rejects.toThrow("unavailable");
  await expect(calculate()).rejects.toThrow("unavailable");
});
