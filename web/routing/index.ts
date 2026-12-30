import { directions } from "./directions";
import type { DatasetPlugin } from "../shell";
import type { MapTool } from "../mapping/contract";
export const routing: DatasetPlugin<MapTool> = {
  id: "routing",
  version: "0.1.0",
  dataset: "graph",
  contribute(read, services) {
    return {
      id: "routing",
      name: "Plan route",
      placeAction: () => "Directions",
      open(content, map, at, name) {
        return directions(content, map, read, at, services, name);
      },
    };
  },
};
