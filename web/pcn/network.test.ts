import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { pcn } from "./index";
import { paths, osmFile } from "./files";
import { publication, freshness } from "../publication";
import { decodePlaces, placeSearch } from "../mapping/search";

const root = resolve(import.meta.dir, "../../data/singapore");

test("Everyday and Connectors include OpenStreetMap park connectors", async () => {
  const bundled = [
    "",
    "lta",
    "park",
    "osm-pcn",
    "osm-cycle",
    "loop",
    "RIR",
    "RAIL CORRIDOR",
    "existing",
    "EXISTING",
  ];
  const guide = [
    "guide-pcn",
    "guide-cycle",
    "guide-park",
    "guide-rail",
    "guide-island",
    "guide-east",
    "closed",
    "diversion",
  ];
  const layer = pcn.contribute(async (query) => {
    expect(JSON.parse(query.get("groups")!)).toEqual([...bundled, ...guide]);
    return Response.json({
      metadata: {
        version: "v1",
        schema: "pcn.v1",
        freshness: "fresh",
        missing: [],
        overview: true,
        sources: Object.fromEntries(
          Object.entries(publication(root).sources)
            .filter(([id]) => id !== "routing")
            .map(([id, { counts }]) => [id, { counts, freshness: "fresh" }]),
        ),
      },
      features: [],
    });
  }, {});
  const pub = await layer.load(
    [103.81, 1.28, 103.95, 1.4],
    new AbortController().signal,
    layer.initialGroups,
  );
  expect(pub!.groups.filter((g) => g.visible).map((g) => g.id)).toEqual(
    bundled,
  );
  expect(pub!.groups.find((g) => g.id === "park")?.zoomIn).toBeTrue();
  expect(layer.describe({ source: "osm-pcn" }).detail).toContain(
    "OpenStreetMap",
  );
  const presets = pub!.presets!.options;
  expect(presets.find((p) => p.label === "Everyday")!.ids).toEqual(bundled);
  expect(presets.find((p) => p.label === "Connectors")!.ids).toContain(
    "osm-pcn",
  );
});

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

test("only a publication with per-source metadata can supply map layers", async () => {
  for (const sources of [undefined, {}, []]) {
    const layer = pcn.contribute(
      async () =>
        Response.json({
          metadata: {
            schema: "pcn.v1",
            version: "test",
            freshness: "fresh",
            sources,
            missing: [],
          },
          features: [],
        }),
      {},
    );
    await expect(
      layer.load([103.8, 1.3, 103.9, 1.4], new AbortController().signal),
    ).rejects.toThrow("Invalid layer metadata");
  }
});

test("a section review supplies evidence but cannot grant access", async () => {
  const review = {
    title: "Reviewed section",
    checked: "2026-12-10",
    note: "Partial opening.",
    url: "https://example.org/notice",
  };
  const layer = pcn.contribute(
    async () =>
      Response.json({
        metadata: {
          version: "test",
          schema: "pcn.v1",
          freshness: "fresh",
          missing: [],
          sources: {
            loop: { freshness: "fresh", counts: { existing: 1, planned: 1 } },
          },
        },
        features: ["existing", "planned"].map((status) => ({
          properties: { source: "loop", review: { ...review, status } },
        })),
      }),
    {},
  );
  const result = await layer.load(
    [103.8, 1.3, 103.9, 1.4],
    new AbortController().signal,
  );
  expect(result?.groups.map(({ id }) => id)).toEqual(["existing", "planned"]);
  const descriptions = result!.data.features.map((f) =>
    layer.describe(f.properties!),
  );
  expect(descriptions[0].detail).toContain("Existing");
  expect(descriptions[1].detail).toContain("Planned");
  for (const { title, detail, evidence } of descriptions) {
    expect(title).toBe(review.title);
    expect(detail).toContain(review.note);
    expect(detail).toContain(review.checked);
    expect(detail).toContain("Access unverified");
    expect(evidence?.url).toBe(review.url);
  }
  expect(layer.describe({ source: "PCN" }).detail).toContain("Indicative");
  expect(layer.describe({ source: "PLANNED" }).detail).toContain(
    "Do not assume",
  );
  expect(
    layer.describe({ source: "CONFLICT", sourceIds: "[1,2]" }).detail,
  ).toContain("Both existing and planned");
  expect(layer.describe({ source: "loop" }).detail).toContain(
    "Cycling unknown",
  );
  expect(layer.describe({ source: "park" }).title).toBe("Park track");
  expect(
    layer.describe({ source: "", walking: null, cycling: "N" }).detail,
  ).toContain("Walking unknown · Cycling prohibited");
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
    const search = placeSearch(decodePlaces(items));
    expect(search("098585")[0].name).toBe("VivoCity");
    expect(search("Vivo City")[0].postcode).toBe("098585");
    expect(search("Blk 123 AMK Ave 6")[0].postcode).toBe("560123");
    expect(search("NS17")[0].name).toBe("Bishan");
    expect(search("Singapore Flyer")[0].name).toBe("Singapore Flyer");
    expect(search("NUS")[0].name).toBe("National University of Singapore");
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
    release.sources.routing.file = previous.file = fixture("earlier");
    write("current.json", JSON.stringify(release));
    write("releases/" + release.version + ".json", JSON.stringify(release));
    const first = routingFile(path);
    expect(first.version).toBe(previous.version);
    graph.version = "b".repeat(64);
    release.sources.routing.file = graph.file = fixture("latest");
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

test("a combined street and graph record cannot replace the two independent sources", () => {
  const path = mkdtempSync(resolve(tmpdir(), "alwayspcn-schema-"));
  try {
    const release = publication(root);
    const { osm, routing } = release.sources;
    osm.graph = routing.graph;
    delete release.sources.routing;
    writeFileSync(resolve(path, "current.json"), JSON.stringify(release));
    expect(() => publication(path)).toThrow("Invalid network manifest");
    expect(() => routingFile(path)).toThrow("Invalid network manifest");
  } finally {
    rmSync(path, { recursive: true, force: true });
  }
});
