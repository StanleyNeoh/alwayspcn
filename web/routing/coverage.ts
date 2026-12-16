import type { Point } from "../mapping/contract";
export function coverage(route: {
  metres: number;
  geometry: Point[];
  segments: { metres: number; attributes: Record<string, boolean | null> }[];
}) {
  const highlights: Point[][] = [];
  let covered = 0,
    unknown = 0;
  route.segments.forEach(({ attributes, metres }, i) => {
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
  return { label, description, highlights };
}
