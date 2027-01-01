import type { Point } from "../mapping/contract";
import type { Mode } from "./graph";
import { project, type solve } from "./solve";

export type Route = ReturnType<typeof solve>;
export type Cue = {
  at: number;
  kind:
    | "left"
    | "right"
    | "bear-left"
    | "bear-right"
    | "turn-around"
    | "walk"
    | "waypoint"
    | "destination"
    | "direction";
  text: string;
  road?: string;
  walk?: boolean;
};

export function separation(a: Point, b: Point) {
  return Math.hypot(
    (b[0] - a[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180),
    (b[1] - a[1]) * 110574,
  );
}

function bearing(a: Point, b: Point) {
  return (
    (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) *
      180) /
    Math.PI
  );
}

function turns(route: Route, distances: number[], cycling: boolean) {
  const cues: Cue[] = [];
  const { geometry, segments } = route;
  // Sample both sides of a junction. Very short link fragments, such as
  // crossing ramps, don't reliably describe the approach or exit direction.
  function sample(vertex: number, step: 1 | -1): Point {
    let i = vertex;
    while (geometry[i + step]) {
      const next = i + step;
      const d = Math.abs(distances[next] - distances[vertex]);
      if (d >= 12) {
        const t = (d - 12) / Math.abs(distances[next] - distances[i]);
        const [x, y] = geometry[next];
        return [x + (geometry[i][0] - x) * t, y + (geometry[i][1] - y) * t];
      }
      i = next;
    }
    return geometry[i];
  }
  for (let i = 1; i < segments.length; i++) {
    const incoming = segments[i - 1],
      outgoing = segments[i];
    const at = distances[i];
    const road = outgoing.name;
    const p = geometry[i];
    const delta =
      ((bearing(p, sample(i, 1)) - bearing(sample(i, -1), p) + 540) % 360) -
      180;
    const angle = Math.abs(delta);
    const startsWalk =
      cycling && outgoing.attributes.dismount && !incoming.attributes.dismount;
    const threshold = outgoing.junction ? 30 : 65;
    if (angle >= threshold) {
      const right = delta > 0;
      const turn: Cue =
        angle >= 155
          ? { at, kind: "turn-around", text: "Turn around", road }
          : angle >= 48
            ? {
                at,
                kind: right ? "right" : "left",
                text: right ? "Turn right" : "Turn left",
                road,
              }
            : {
                at,
                kind: right ? "bear-right" : "bear-left",
                text: right ? "Bear right" : "Bear left",
                road,
              };
      // A tight corner spanning multiple vertices should produce a single cue.
      const last = cues.at(-1);
      if (startsWalk) turn.walk = true;
      if (last && at - last.at < 12 && last.kind === turn.kind) {
        if (startsWalk) last.walk = true;
        last.road ??= road;
        continue;
      }
      cues.push(turn);
    } else if (startsWalk) {
      cues.push({ at, kind: "walk", text: "Walk your bike", road });
    }
  }
  return cues;
}

/** Match only the current leg. Passing a later leg on a loop must not skip
 * a waypoint, even when both paths share the very same coordinates. */
export function guidance(route: Route, mode: Mode, viaOffset = 0) {
  const { geometry, segments, metres, stops } = route;
  const stopMetres = route.stopMetres ?? [0, metres];
  const cycling = mode === "cycling";
  const distances = [0];
  const minutes = [0];
  for (const edge of segments) {
    distances.push(distances.at(-1)! + edge.metres);
    const speed = cycling && !edge.attributes.dismount ? 250 : 80;
    minutes.push(minutes.at(-1)! + edge.metres / speed);
  }
  const cues = turns(route, distances, cycling);
  let passed = 0;
  let progress = 0;
  let furthest = 0;
  let reversing: number | undefined;
  let last: { point: Point; time: number; accuracy: number } | undefined;

  function closest(point: Point, leg: number) {
    let best:
      | {
          along: number;
          gap: number;
          score: number;
          segment: number;
          snapped: Point;
        }
      | undefined;
    const moved = last ? separation(last.point, point) : 0;
    for (let i = 0; i < segments.length; i++) {
      if (distances[i] >= stopMetres[leg + 1]) break;
      if (distances[i + 1] <= stopMetres[leg]) continue;
      const {
        t,
        distance,
        point: snapped,
      } = project(point, geometry[i], geometry[i + 1]);
      if (!Number.isFinite(distance)) continue;
      const along = distances[i] + t * segments[i].metres;
      // Prefer continuity at crossings and out-and-back sections. The bias
      // is bounded so a clear fix farther along can resume after a gap.
      const jump = Math.abs(along - progress);
      const score =
        distance + Math.min(22, Math.max(0, jump - moved * 1.5) * 0.12);
      if (
        !best ||
        score < best.score ||
        (score === best.score && jump < Math.abs(best.along - progress))
      )
        best = { along, gap: distance, score, segment: i, snapped };
    }
    return best;
  }

  return (point: Point, accuracy: number, time = Date.now()) => {
    // A cyclist can pass a stop between two GPS updates. Only count a
    // short crossing close to the stop with a fix on the outgoing leg.
    const endOfLeg = stopMetres[passed + 1];
    if (
      last &&
      passed + 2 < stops.length &&
      endOfLeg - progress <= 60 &&
      accuracy <= 20 &&
      last.accuracy <= 20 &&
      time >= last.time &&
      time - last.time <= 15000 &&
      separation(point, stops[passed + 1]) <= 60
    ) {
      const crossing = project(stops[passed + 1], last.point, point);
      if (crossing.t > 0 && crossing.t < 1 && crossing.distance <= 12) {
        const next = closest(point, passed + 1);
        if (
          next &&
          next.gap <= 20 &&
          next.along > endOfLeg &&
          next.along - endOfLeg <= 60
        )
          passed++;
      }
    }
    const match = closest(point, passed);
    if (!match || match.gap > Math.max(32, accuracy * 1.4))
      return { status: "off" as const, gap: match?.gap ?? Infinity, passed };
    last = { point, time, accuracy };
    progress = match.along;
    furthest = Math.max(progress, furthest);
    if (furthest - progress > 40)
      reversing = Math.min(progress, reversing ?? Infinity);
    if (reversing !== undefined && progress - reversing > 20) {
      reversing = undefined;
      furthest = progress;
    }
    const end = stopMetres[passed + 1];
    const radius = Math.min(18, (end - stopMetres[passed]) * 0.4);
    if (
      accuracy <= 30 &&
      end - progress <= radius &&
      separation(point, stops[passed + 1]) <= radius
    ) {
      if (passed + 2 === stops.length) return { status: "arrived" as const };
      passed++;
    }
    const nextStop = stopMetres[passed + 1];
    const next = cues.find(
      (cue) =>
        cue.at > progress - 5 && (cue.kind !== "walk" || cue.at > progress),
    );
    const i =
      match.segment + 1 < segments.length &&
      progress >= distances[match.segment + 1]
        ? match.segment + 1
        : match.segment;
    const fraction = (progress - distances[i]) / segments[i].metres;
    const spent = minutes[i] + fraction * (minutes[i + 1] - minutes[i]);
    const left = Math.max(0, metres - progress);
    let cue: Cue;
    if (reversing !== undefined) {
      cue = { at: progress, kind: "direction", text: "Check your direction" };
    } else if (next && next.at <= nextStop) {
      cue = next;
    } else if (passed + 2 < stops.length) {
      cue = {
        at: nextStop,
        kind: "waypoint",
        text: "Waypoint " + (viaOffset + passed + 1),
      };
    } else {
      cue = { at: metres, kind: "destination", text: "Destination ahead" };
    }
    return {
      status: "on" as const,
      passed,
      cue,
      cursor: { segment: i, point: match.snapped },
      ahead: Math.max(0, cue.at - progress),
      remaining: left,
      minutes: Math.max(1, Math.ceil(minutes.at(-1)! - spent)),
      dismount: cycling && segments[i].attributes.dismount === true,
      road: segments[i].name,
    };
  };
}
