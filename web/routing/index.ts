import type { DatasetPlugin } from "../shell";
import type { MapTool } from "../mapping/contract";
import { planner } from "./planner";

export const routing: DatasetPlugin<MapTool> = {
  id: "routing",
  version: "0.1.0",
  dataset: "graph",
  contribute(read) {
    const weights: Record<string, number> = {};
    return {
      id: "routing",
      name: "Plan route",
      open: (content, map) => planner(content, map, read, weights),
    };
  },
};
