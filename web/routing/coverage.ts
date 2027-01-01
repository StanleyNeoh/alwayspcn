import type { Point, SketchStroke } from "../mapping/contract";
import { distanceLabel } from "./stops";

/** Split at the matched point on the line, never at a noisy GPS reading.
 * Draw the remaining route last so shared out-and-back sections stay visible. */
export function activePath(
  route: Parameters<typeof coverage>[0],
  cycling: boolean,
  { segment, point }: { segment: number; point: Point },
): SketchStroke[] {
  const next = coverage(
    {
      metres: route.metres,
      segments: route.segments.slice(segment),
      geometry: [point, ...route.geometry.slice(segment + 1)],
    },
    cycling,
  );
  return [
    {
      color: "#92a8a1",
      lines: [[...route.geometry.slice(0, segment + 1), point]],
    },
    ...next.strokes,
  ];
}

export function coverage(
  route: {
    metres: number;
    geometry: Point[];
    segments: { metres: number; attributes: Record<string, boolean | null> }[];
  },
  cycling = false,
) {
  const connectors: Point[][] = [];
  const other: Point[][] = [];
  const walk: Point[][] = [];
  let previous: Point[][] | undefined;
  let dismounting = false;
  let walking = 0;
  let covered = 0,
    unknown = 0;
  route.segments.forEach(({ attributes, metres }, i) => {
    const paths = attributes.pcn === true ? connectors : other;
    if (attributes.pcn === true) covered += metres;
    else if (attributes.pcn == null) unknown += metres;
    // Join adjacent edges so the dash pattern continues through vertices.
    // A dismount can also be on a park connector, so trace it independently.
    if (paths !== previous) paths.push([route.geometry[i]]);
    paths[paths.length - 1].push(route.geometry[i + 1]);
    previous = paths;
    const mustWalk = cycling && attributes.dismount === true;
    if (mustWalk) {
      walking += metres;
      if (!dismounting) walk.push([route.geometry[i]]);
      walk[walk.length - 1].push(route.geometry[i + 1]);
    }
    dismounting = mustWalk;
  });
  const label =
    unknown === route.metres
      ? "PCN data unavailable"
      : Math.round((covered / route.metres) * 100) + "% PCN";
  const description = label + " · " + Math.round(unknown) + " m unknown";
  const strokes: (SketchStroke & { label: string })[] = [];
  if (other.length)
    strokes.push({
      color: "#5141d6",
      label: connectors.length ? "Other sections" : "Route",
      lines: other,
    });
  if (connectors.length)
    strokes.push({
      color: "#00845e",
      label: "Park connector",
      lines: connectors,
    });
  if (walk.length)
    strokes.push({
      color: "#d95009",
      label: "Walk your bike · " + distanceLabel(Math.ceil(walking)) + " total",
      lines: walk,
      dashed: true,
    });
  return { label, description, strokes };
}
