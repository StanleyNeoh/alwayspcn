import type { DatasetPlugin } from "../shell";
import type { MapTool } from "../mapping/contract";
import { planner } from "./planner";

import { connectedVersion, singaporePlanner } from "./variant";
import { registerTrips, placeAction, type Trip } from "./restore";
export const routing: DatasetPlugin<MapTool> = {
  id: "routing",
  version: "0.1.0",
  dataset: "graph",
  contribute(read, saved, launch, services) {
    let weights: Record<string, number> = singaporePlanner() ? { dismount: -1 } : {};
    let trip: Trip | undefined;
    if (saved)
      registerTrips(saved, (profile, route) => {
        weights = profile;
        trip = route;
        launch();
      });
    return {
      id: "routing",
      name: "Plan route",
      placeAction: singaporePlanner()
        ? () => "Directions"
        : connectedVersion()
          ? undefined
          : placeAction,
      open(content, map, at) {
        const initial = trip;
        trip = undefined;
        return planner(
          content,
          map,
          read,
          weights,
          saved,
          initial,
          at,
          services,
        );
      },
    };
  },
};
