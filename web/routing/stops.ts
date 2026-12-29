import type { Penalties } from "./penalties";
import type { Mode } from "./graph";
import type { Request } from "./solve";
import type { Point } from "../mapping/contract";

export const MAX_STOPS = 34;

export function directionsRequest(
  points: (Point | undefined)[],
  mode: Mode,
  penalties: Penalties,
  tolerance = 20,
): Request | undefined {
  if (
    points.length < 2 ||
    points.length > MAX_STOPS ||
    !points.every((point): point is Point => !!point)
  )
    return;
  return {
    mode,
    origin: points[0],
    destination: points[points.length - 1],
    waypoints: points.slice(1, -1),
    penalties: { ...penalties },
    tolerance,
  };
}

export function distanceLabel(metres: number) {
  return metres >= 1000
    ? (metres / 1000).toFixed(1) + " km"
    : Math.round(metres) + " m";
}

export function fieldName(i: number, last: number) {
  return i === 0 ? "From" : i === last ? "To" : "Via " + i;
}

export function stopName(i: number, last: number) {
  return i === 0 ? "Start" : i === last ? "End" : "Waypoint " + i;
}

export function coordinates([lng, lat]: Point) {
  return lat.toFixed(5) + ", " + lng.toFixed(5);
}

export function snappedStops(points: Point[], stops: Point[]) {
  return stops.map((stop, i) => {
    const [lng, lat] = points[i];
    const metres = Math.hypot(
      (stop[0] - lng) * Math.cos((lat * Math.PI) / 180) * 111320,
      (stop[1] - lat) * 110574,
    );
    return (
      fieldName(i, stops.length - 1) +
      " · " +
      coordinates(stop) +
      " · " +
      Math.round(metres) +
      " m from pin"
    );
  });
}
