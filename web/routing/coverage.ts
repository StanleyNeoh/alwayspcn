import type { Point } from "../mapping/contract";
export function coverage(
  route: {
    metres: number;
    geometry: Point[];
    segments: { metres: number; attributes: Record<string, boolean | null> }[];
  },
  cycling = false,
) {
  const highlights: Point[][] = [];
  const walkBike: Point[][] = [];
  let walking = 0;
  let covered = 0,
    unknown = 0;
  route.segments.forEach(({ attributes, metres }, i) => {
    if (cycling && attributes.dismount === true) {
      walking += metres;
      walkBike.push(route.geometry.slice(i, i + 2));
    }
    if (attributes.pcn === true) {
      covered += metres;
      highlights.push(route.geometry.slice(i, i + 2));
    } else if (attributes.pcn == null) unknown += metres;
  });
  const label =
    unknown === route.metres
      ? "PCN data unavailable"
      : Math.round((covered / route.metres) * 100) + "% PCN";
  const description = label + " · " + Math.round(unknown) + " m unknown";
  const instruction = walkBike.length
    ? "Walk your bike for " + Math.ceil(walking) + " m"
    : "";
  return {
    label,
    description,
    highlights,
    ...(instruction ? { walkBike, instruction } : {}),
  };
}
