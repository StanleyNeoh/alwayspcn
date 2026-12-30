import type { Graph } from "./graph";
import type { Penalties } from "./penalties";

export const neutral: Penalties = {
  pcn: 1,
  cycling_path: 1,
  footpath: 1,
  road_local: 1,
  road_secondary: 1,
  road_major: 1,
};

export const classes = [
  "road_local",
  "cycling_path",
  "footpath",
  "road_secondary",
  "road_major",
];

export function sampleGraph(
  links = [0, 1, 111, 15, 1],
  xy = [103, 1, 103.001, 1],
): Graph {
  return {
    schema: "routing.v1",
    version: "fixture",
    warning: "Test data",
    expires: "2099-01-01",
    source: {
      id: "singapore",
      attribution: "OpenStreetMap",
      sourceUrl: "https://www.openstreetmap.org/copyright",
      licence: "ODbL 1.0",
      licenceUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
      accessed: "2026-12-01",
      version: "test",
    },
    compact: { xy, links, pathTypes: classes },
  };
}

export function envelope(fields: object = sampleGraph()) {
  const payload = JSON.stringify(fields);
  return {
    payload,
    version: new Bun.CryptoHasher("sha256").update(payload).digest("hex"),
  };
}
