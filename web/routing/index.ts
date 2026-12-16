import type { DatasetPlugin } from "../shell";
import type { MapTool, Point } from "../mapping/contract";
import { planner } from "./planner";

export interface Trip {
  points: Point[];
  mode: string;
  tolerance: string;
}

export const routing: DatasetPlugin<MapTool> = {
  id: "routing",
  version: "0.1.0",
  dataset: "graph",
  permissions: ["location"],
  contribute(read, saved, launch, location) {
    let weights: Record<string, number> = {};
    let trip: Trip | undefined;
    function restore(value: object, route?: Trip) {
      const { weights: restored } = value as {
        weights: Record<string, number>;
      };
      if (
        !restored ||
        typeof restored !== "object" ||
        Array.isArray(restored) ||
        !Object.values(restored).every(
          (w) => Number.isFinite(w) && Math.abs(w) <= 1,
        )
      )
        throw Error();
      weights = { ...restored };
      trip = route;
      launch();
    }
    saved?.register("Profile", (value) => restore(value));
    saved?.register("Route", (value) => {
      const route = value as Trip;
      if (
        !["walking", "cycling"].includes(route.mode) ||
        !["0", "10", "20", "50", "100"].includes(route.tolerance) ||
        !Array.isArray(route.points) ||
        route.points.length < 2 ||
        !route.points.every(
          (p) =>
            Array.isArray(p) &&
            p.length === 2 &&
            p.every(Number.isFinite) &&
            Math.abs(p[0]) <= 180 &&
            Math.abs(p[1]) <= 90,
        )
      )
        throw Error();
      restore(value, route);
    });
    return {
      id: "routing",
      name: "Plan route",
      placeAction: ([lng, lat]) =>
        lng === 103.827931 && lat === 1.341192 ? "Directions" : undefined,
      open(content, map, at) {
        const initial = trip;
        trip = undefined;
        return planner(content, map, read, weights, saved, initial, at, location);
      },
    };
  },
};
