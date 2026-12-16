import type { Progress, Route } from "./progress";

/** One cursor per journey. Consume only confirmed route progress. */
export function guidance(route: Route) {
  const turns: { at: number; action: string }[] = [];
  let at = 0;
  for (let i = 1; i < route.geometry.length - 1; i++) {
    at += route.segments[i - 1].metres;
    // Compare headings across sub-metre digitisation noise. Preserve the
    // original segment lengths for the cursor, including the skipped links.
    if (route.segments[i - 1].metres < 1) continue;
    let outgoing = i;
    while (
      outgoing < route.segments.length &&
      route.segments[outgoing].metres < 1
    )
      outgoing++;
    if (outgoing === route.segments.length) break;
    const a = route.geometry[i - 1],
      b = route.geometry[i];
    const c = route.geometry[outgoing + 1];
    const before = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const after = Math.atan2(c[1] - b[1], c[0] - b[0]);
    const delta = after - before;
    const angle =
      (Math.atan2(Math.sin(delta), Math.cos(delta)) * 180) / Math.PI;
    if (Math.abs(angle) < 35) continue;
    const action =
      Math.abs(angle) >= 165
        ? "Turn around"
        : angle > 0
          ? "Turn left"
          : "Turn right";
    turns.push({ at, action });
  }
  turns.push({ at: route.metres, action: "Destination" });

  let index = 0;
  let announced = -1;
  return ({ status, metres }: Progress) => {
    if (status !== "tracking") return;
    while (index < turns.length - 1 && turns[index].at < metres) index++;
    const { at, action } = turns[index];
    const distance = Math.round(at - metres);
    const instruction =
      distance > 0
        ? action + " in " + distance + " m"
        : index === turns.length - 1
          ? "At destination"
          : action + " now";
    const announce = distance <= 50 && index !== announced;
    if (announce) announced = index;
    return { instruction, announce };
  };
}
