import type { Point } from "../mapping/contract";

export const MAX_STOPS = 34;
export const pickTip =
  "Tap the map to set your start and end. Select a stop to move it.";
export const snapTip =
  "Planning only. Stops can move up to 250 m to a mapped path. Check access to each path yourself.";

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
      stopName(i, stops.length - 1) +
      " · " +
      coordinates(stop) +
      " · " +
      Math.round(metres) +
      " m from pin"
    );
  });
}
