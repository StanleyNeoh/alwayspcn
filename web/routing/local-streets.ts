import type { LocalStreets } from "../mapping/contract";
import type { Graph } from "./graph";

/** Build only the visible part of the public graph in the device worker.
 * Join adjacent links from each way so labels have space along a line. */
export function localStreets(
  { xy, links, names, pathTypes }: Graph["compact"],
  [west, south, east, north]: Parameters<LocalStreets>[0],
  zoom: number,
): Awaited<ReturnType<LocalStreets>> {
  const features: Awaited<ReturnType<LocalStreets>>["features"] = [];
  const area = (east - west) * (north - south);
  const country = area > 0.08 || zoom < 11;
  const overview = area > 0.012 || zoom < 13;
  let previousWay = -1;
  let previousEnd = -1;
  for (let i = 0; i < links.length; i += 5) {
    const a = links[i] * 2,
      b = links[i + 1] * 2;
    if (
      (xy[a] < west && xy[b] < west) ||
      (xy[a] > east && xy[b] > east) ||
      (xy[a + 1] < south && xy[b + 1] < south) ||
      (xy[a + 1] > north && xy[b + 1] > north)
    )
      continue;
    const flags = links[i + 3],
      way = links[i + 4];
    const kind = flags & 16 ? "pcn" : pathTypes[flags >>> 6];
    if (
      overview &&
      kind !== "pcn" &&
      kind !== "road_major" &&
      (country || kind !== "road_secondary")
    )
      continue;
    if (zoom < 15 && kind === "footpath") continue;
    if (
      way !== previousWay ||
      a !== previousEnd ||
      features.at(-1)?.properties.kind !== kind
    ) {
      features.push({
        type: "Feature",
        properties: { kind, name: zoom >= 13 ? names?.[way] : undefined },
        geometry: { type: "LineString", coordinates: [[xy[a], xy[a + 1]]] },
      });
    }
    features.at(-1)!.geometry.coordinates.push([xy[b], xy[b + 1]]);
    previousWay = way;
    previousEnd = b;
  }
  return { type: "FeatureCollection", features };
}
