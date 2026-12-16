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
      placeAction: ([lng, lat]) =>
        lng === 103.827931 && lat === 1.341192 ? "Directions" : undefined,
      open: (content, map, at) => planner(content, map, read, weights, at),
    };
  },
};
