import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { pcn } from "./index";
import { paths, osmFile } from "./files";
import { publication, freshness } from "../publication";

const root = resolve(import.meta.dir, "../../data/singapore");
test("freshness uses successful checks and absolute graph expiry", () => {
  const { sources } = publication(root);
  const now = Date.parse(sources.tracks.checked);
  const day = 86400000;
  expect(freshness(sources.tracks, now)).toBe("fresh");
  expect(freshness(sources.tracks, now + 30 * day)).toBe("stale");
  expect(freshness(sources.tracks, now + 90 * day)).toBe("expired");
  expect(
    freshness(sources.routing, Date.parse(sources.routing.graph!.expires)),
  ).toBe("expired");
});

test("a portable viewport reports source credits and individual status without inferring permissions", async () => {
  const feed = {
    attribution: "LTA Cycling Path Network",
    checked: "2026-12-25",
    accessed: "2026-12-24",
    licence: "Singapore Open Data Licence 1.0",
    licenceUrl: "https://data.gov.sg/open-data-licence",
    sourceUrl: "https://data.gov.sg/",
    counts: { lta: 8523 },
    freshness: "fresh",
  };
  const layer = pcn.contribute(
    async () =>
      Response.json({
        metadata: {
          version: "v1",
          schema: "pcn.v1",
          sources: {
            lta: feed,
            tracks: {
              ...feed,
              attribution: "NParks Tracks",
              freshness: "expired",
              counts: { "": 2765 },
            },
          },
          freshness: "stale",
          missing: ["osm"],
          overview: false,
        },
        features: [
          {
            id: 42,
            geometry: {
              type: "LineString",
              coordinates: [
                [103.8, 1.35],
                [103.81, 1.35],
              ],
            },
            properties: { source: "lta", name: "Sengkang" },
          },
        ],
      }),
    { register() {}, save() {} },
    () => {},
    {},
  );
  const result = await layer.load(
    [103.8, 1.3, 103.9, 1.4],
    new AbortController().signal,
  );
  expect(result?.groups?.find((g) => g.id === "lta")?.label).toContain(
    "Cycling",
  );
  expect(result?.sources?.find((s) => s.id === "tracks")?.freshness).toBe(
    "expired",
  );
  expect(result?.notice).toContain("unavailable");
  expect(layer.describe({ source: "lta", name: "Sengkang" }).detail).toContain(
    "unverified",
  );
  expect(layer.describe({ source: "closed", name: "Bridge" }).detail).toContain(
    "closure",
  );
  expect(layer.describe({ source: "roads", name: "PIE" }).detail).toContain(
    "access",
  );
});

test("index lookup returns actual Singapore properties and independently downloadable OSM data", async () => {
  const previous = process.env.APCN_NETWORK_DIR;
  process.env.APCN_NETWORK_DIR = root;
  const clock = Date.now;
  try {
    const release = publication(root);
    Date.now = () => Date.parse(release.sources.osm.accessed);
    const res = paths([103.86, 1.31, 103.88, 1.33], false);
    const body = await res.json();
    expect(body.metadata.missing).toEqual([]);
    expect(body.features).toContainEqual(
      expect.objectContaining({ id: 15043 }),
    );
    expect(
      body.features.some((f: { properties: { source: string } }) =>
        ["streets", "roads"].includes(f.properties.source),
      ),
    ).toBeTrue();
    const filtered = await paths([103.86, 1.31, 103.88, 1.33], false, [
      "lta",
    ]).json();
    expect(filtered.metadata.partial).toBeTrue();
    expect(filtered.features.length).toBeGreaterThan(0);
    expect(
      filtered.features.every(
        (f: { properties: { source: string } }) =>
          f.properties.source === "lta",
      ),
    ).toBeTrue();
    const overview = await paths([103.81, 1.28, 103.95, 1.4], false, [
      "roads",
      "service",
      "streets",
    ]).json();
    expect(overview.metadata.overview).toBeTrue();
    expect(overview.features).toHaveLength(0);
    const hidden = await paths([103.86, 1.31, 103.88, 1.33], false, []).json();
    expect(hidden.features).toHaveLength(0);
    expect(hidden.metadata.sources.osm.freshness).toBe("fresh");
    expect(hidden.metadata.missing).toEqual([]);
    const response = osmFile(new URLSearchParams({ catalog: "places" }));
    const items = JSON.parse(
      new TextDecoder().decode(
        Bun.gunzipSync(new Uint8Array(await response.arrayBuffer())),
      ),
    );
    expect(items.length).toBeGreaterThan(1000);
    Date.now = () => Date.parse(release.sources.osm.expires!);
    expect(osmFile(new URLSearchParams({ catalog: "places" })).status).toBe(
      503,
    );
    const expired = await paths([103.86, 1.31, 103.88, 1.33], false, [
      "lta",
      "roads",
    ]).json();
    expect(expired.metadata.sources.osm.freshness).toBe("expired");
    expect(expired.features).toEqual(filtered.features);
    expect(expired.metadata.freshness).toBe("stale");
  } finally {
    Date.now = clock;
    if (previous === undefined) delete process.env.APCN_NETWORK_DIR;
    else process.env.APCN_NETWORK_DIR = previous;
  }
});

import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { routingFile } from "../publication";

test("an exact retained download survives refresh without allowing an old graph to become current", () => {
  const path = mkdtempSync(resolve(tmpdir(), "alwayspcn-release-"));
  const clock = Date.now;
  try {
    const release = publication(root);
    Date.now = () => Date.parse(release.sources.routing.checked);
    const previous = release.sources.routing.graph!;
    const graph = structuredClone(previous);
    const archive = resolve(path, "releases");
    mkdirSync(archive);
    const write = (name: string, data: string) =>
      writeFileSync(resolve(path, name), data);
    const fixture = (name: string) => {
      const bytes = Bun.gzipSync(new TextEncoder().encode(name));
      const file =
        new Bun.CryptoHasher("sha256").update(bytes).digest("hex") + ".json.gz";
      writeFileSync(resolve(path, file), bytes);
      return file;
    };
    previous.file = fixture("earlier");
    write("current.json", JSON.stringify(release));
    write("releases/" + release.version + ".json", JSON.stringify(release));
    const first = routingFile(path);
    expect(first.version).toBe(previous.version);
    graph.version = "b".repeat(64);
    graph.file = fixture("latest");
    graph.expires = new Date(
      Date.parse(previous.expires) + 86400000,
    ).toISOString();
    release.version = "c".repeat(64);

    release.sources.routing.graph = graph;
    release.sources.routing.expires = graph.expires;
    write("current.json", JSON.stringify(release));
    const prior = routingFile(path, previous.version);
    expect(prior.active).toBeFalse();
    expect(prior.read()).toEqual(first.read());
    expect(routingFile(path).version).toBe(graph.version);
    expect(routingFile(path).active).toBeTrue();
    expect(() => routingFile(path, "0".repeat(64))).toThrow("unavailable");
    expect(() => routingFile(path, "../other")).toThrow(
      "Invalid graph version",
    );
    Date.now = () => Date.parse(previous.expires);
    expect(() => routingFile(path, previous.version)).toThrow("unavailable");
    expect(routingFile(path).version).toBe(graph.version);
  } finally {
    Date.now = clock;
    rmSync(path, { recursive: true, force: true });
  }
});
