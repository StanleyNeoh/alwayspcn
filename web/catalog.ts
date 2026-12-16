import type { Manifest, Resource } from "./plugins";
export const resources: Resource[] = [
  { id: "pcn", audience: "everyone" },
  { id: "graph", audience: "everyone" },
];
const stock = {
  audience: "everyone" as const,
  platforms: ["web"],
  guest: true,
  version: "0.1.0",
  optional: [],
  optionalData: [],
};
export const catalog: Manifest[] = [
  {
    ...stock,
    id: "mapping",
    name: "Mapping",
    workspace: true,
    mandatoryGuest: true,
    extends: [],
    required: [],
    permissions: ["location", "saved"],
    capabilities: ["Workspace", "Layers", "Search"],
    datasets: [],
  },
  {
    ...stock,
    id: "pcn-overlay",
    name: "Park connectors",
    extends: ["mapping"],
    required: [{ id: "mapping", version: "0.1.0" }],
    permissions: ["dataset"],
    capabilities: ["Layer", "Inspector"],
    datasets: ["pcn"],
  },
  {
    ...stock,
    id: "routing",
    name: "Routing",
    mandatoryGuest: true,
    extends: ["mapping"],
    required: [{ id: "mapping", version: "0.1.0" }],
    permissions: ["dataset", "saved"],
    capabilities: ["Directions"],
    datasets: ["graph"],
  },
];
