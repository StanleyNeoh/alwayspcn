import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

export type Source = {
  attribution: string;
  sourceUrl: string;
  accessed: string;
  checked: string;
  modified?: string;
  licence: string;
  licenceUrl: string;
  expires?: string;
  expireDays: number;
  warnDays: number;
  file: string;
  counts: Record<string, number>;
  graph?: { version: string; file: string; expires: string };
  places?: string;
};
export type Manifest = {
  schema: "singapore.v1";
  version: string;
  sources: Record<string, Source>;
};

const starter = resolve(import.meta.dir, "../data/singapore");
const local = resolve(import.meta.dir, "../.temp/network");

export function directory() {
  if (process.env.APCN_NETWORK_DIR)
    return resolve(process.env.APCN_NETWORK_DIR);
  return existsSync(local + "/current.json") ? local : starter;
}

export function publication(root = directory()): Manifest {
  return manifest(root + "/current.json");
}

const publicInputs = [
  "tracks",
  "loop",
  "connectors",
  "cycling",
  "lta",
  "osm",
  "routing",
];

function manifest(path: string): Manifest {
  const data: Manifest = JSON.parse(readFileSync(path, "utf8"));
  if (
    data.schema !== "singapore.v1" ||
    !/^[a-f0-9]{64}$/.test(data.version) ||
    !data.sources ||
    !publicInputs.every((name) => data.sources[name]?.file) ||
    !data.sources.osm.places ||
    data.sources.osm.graph !== undefined ||
    data.sources.routing.places !== undefined ||
    data.sources.routing.graph?.file !== data.sources.routing.file ||
    !/^[a-f0-9]{64}$/.test(data.sources.routing.graph.version)
  )
    throw Error("Invalid network manifest");
  return data;
}

export function freshness(source: Source, now = Date.now()) {
  const start = Date.parse(source.checked);
  // Only a successful provider check can advance the check date. The graph
  // also has a hard expiry based on the upstream extract's own timestamp.
  const age = (now - start) / 86400000;
  if (
    !(age >= 0 && age < source.expireDays) ||
    (source.expires && !(now < Date.parse(source.expires))) ||
    (source.graph && !(now < Date.parse(source.graph.expires)))
  )
    return "expired";
  return age >= source.warnDays ? "stale" : "fresh";
}

export function artifact(root: string, name: string) {
  if (!/^[a-f0-9]{64}\.(sqlite|json)\.gz$/.test(name))
    throw Error("Invalid artifact reference");
  const path = root + "/" + name;
  const { mtimeMs, size } = statSync(path);
  return {
    key: path + "/" + mtimeMs + "/" + size,
    read() {
      const data = readFileSync(path);
      if (
        new Bun.CryptoHasher("sha256").update(data).digest("hex") !==
        name.slice(0, 64)
      )
        throw Error("Damaged network file");
      return data;
    },
  };
}

// Only explicit download requests can use a retained graph. Build the lookup
// lazily, once per release, so unknown versions don't rescan every manifest.
let retained:
  | {
      root: string;
      version: string;
      sources: Map<string, { root: string; source: Source }>;
    }
  | undefined;

export function routingFile(root: string, version?: string) {
  const active = publication(root);
  const source = active.sources.routing;
  if (!source?.graph || freshness(source) === "expired")
    throw Error("No eligible Singapore graph");
  if (version === undefined || version === source.graph.version)
    return {
      ...artifact(root, source.graph.file),
      version: source.graph.version,
      active: true,
    };
  if (!/^[a-f0-9]{64}$/.test(version)) throw Error("Invalid graph version");
  if (retained?.root !== root || retained.version !== active.version) {
    const sources = new Map<string, { root: string; source: Source }>();
    function remember(dir: string, file: string, expected?: string) {
      try {
        const release = manifest(file);
        const routing = release.sources.routing;
        if (
          (!expected || release.version === expected) &&
          routing?.graph &&
          freshness(routing) !== "expired"
        )
          sources.set(routing.graph.version, { root: dir, source: routing });
      } catch {
        // A missing or broken archive must not disable another download.
      }
    }
    if (root === local) remember(starter, starter + "/current.json");
    const releases = resolve(root, "releases");
    if (existsSync(releases))
      for (const name of readdirSync(releases)) {
        if (/^[a-f0-9]{64}\.json$/.test(name))
          remember(root, resolve(releases, name), name.slice(0, 64));
      }
    retained = { root, version: active.version, sources };
  }
  const item = retained.sources.get(version);
  if (!item?.source.graph || freshness(item.source) === "expired")
    throw Error("Graph version unavailable");
  return {
    ...artifact(item.root, item.source.graph.file),
    version,
    active: false,
  };
}
