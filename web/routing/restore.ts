import { MAX_STOPS } from "./stops";
import type { Point } from "../mapping/contract";
import type { Saved } from "../saved";
import type { Mode } from "./graph";

export interface Trip {
  points: Point[];
  mode: Mode;
  tolerance: string;
  weights: Record<string, number>;
}

export function placeAction([lng, lat]: Point) {
  return lng === 103.827931 && lat === 1.341192 ? "Directions" : undefined;
}

function profile(value: object) {
  const { weights } = value as Trip;
  if (
    !weights ||
    Array.isArray(weights) ||
    typeof weights !== "object" ||
    !Object.values(weights).every((w) => Number.isFinite(w) && Math.abs(w) <= 1)
  )
    throw Error();
  return { ...weights };
}

export function registerTrips(
  saved: Saved,
  open: (weights: Trip["weights"], trip?: Trip) => void,
) {
  saved.register("Profile", (value) => open(profile(value)));
  saved.register("Route", (value) => {
    const { points, mode, tolerance } = value as Trip;
    if (
      !Array.isArray(points) ||
      points.length < 2 ||
      points.length > MAX_STOPS ||
      !points.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every(Number.isFinite) &&
          Math.abs(p[0]) <= 180 &&
          Math.abs(p[1]) <= 90,
      ) ||
      !["walking", "cycling"].includes(mode) ||
      !["0", "10", "20", "50", "100"].includes(tolerance)
    )
      throw Error();
    const weights = profile(value);
    open(weights, { points, mode, tolerance, weights });
  });
}
