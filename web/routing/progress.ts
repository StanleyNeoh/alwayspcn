import type { Graph, Mode } from "./graph";
import { project, type solve } from "./solve";

export type Route = ReturnType<typeof solve>;
export interface Fix {
  point: [number, number];
  accuracy: number;
  heading: number | null;
  time: number;
}
export interface Progress {
  metres: number;
  status:
    | "waiting"
    | "tracking"
    | "uncertain"
    | "lost"
    | "denied"
    | "off-route"
    | "failed"
    | "rerouting"
    | "closed";
  fix?: Fix;
}

export function usable(fix: Fix) {
  return (
    fix.accuracy >= 0 && fix.accuracy <= 20 && fix.point.every(Number.isFinite)
  );
}

function match(route: Route, fix: Fix, travelled: number) {
  let offset = 0,
    distance = Infinity,
    metres = 0,
    opposed = false;
  route.segments.forEach((segment, index) => {
    const a = route.geometry[index],
      b = route.geometry[index + 1];
    const candidate = project(fix.point, a, b);
    const along = offset + candidate.t * segment.metres;
    // Prefer the outward leg until the traveller reaches the turnaround.
    const returning =
      opposed &&
      Math.abs(candidate.distance - distance) < 0.01 &&
      metres < travelled &&
      offset <= travelled + 5;
    if (candidate.distance < distance - 0.01 || returning) {
      distance = candidate.distance;
      metres = along;
      const bearing = Math.atan2(b[0] - a[0], b[1] - a[1]);
      opposed =
        fix.heading !== null &&
        Math.cos(bearing - (fix.heading * Math.PI) / 180) < -0.5;
    }
    offset += segment.metres;
  });
  return { distance, metres, opposed };
}

export function journey(route: Route, mode: Mode) {
  let progress: Progress = { metres: 0, status: "waiting" };
  // A fix at a turnaround can establish the return leg even when jitter
  // filtering keeps the displayed progress short of the waypoint.
  let lastMatch = 0;
  let last = -Infinity,
    accepted = -Infinity;
  let pending: { time: number; metres: number } | undefined;
  const speed = mode === "walking" ? 4 : 16;

  function update(input: Graph | Fix | "lost" | "denied"): Progress {
    function hold(status: Progress["status"], fix?: Fix) {
      return (progress = { metres: progress.metres, status, fix });
    }
    if (progress.status === "closed") return progress;
    if (typeof input === "string") {
      pending = undefined;
      accepted = -Infinity;
      return hold(input);
    }
    if ("edges" in input) {
      let end = 0;
      const allowed = route.segments.every(
        ({ original: [from, to], metres }) => {
          end += metres;
          return (
            end <= progress.metres ||
            input.edges.some(
              (edge) =>
                edge.from === from &&
                edge.to === to &&
                edge.modes.includes(mode),
            )
          );
        },
      );
      return allowed ? progress : hold("closed");
    }
    const { time, accuracy } = input;
    if (!Number.isFinite(time) || time <= last) return progress;
    last = time;
    const previous = pending;
    pending = undefined;
    if (!usable(input)) return hold("uncertain");
    const { metres, distance, opposed } = match(
      route,
      input,
      Math.max(progress.metres, lastMatch),
    );
    const margin = Math.max(accuracy, 5);
    if (distance > 10 + margin) return hold("off-route", input);
    if (opposed || distance > margin + 3 || metres < progress.metres - margin)
      return hold("uncertain");

    // Require confirmation after a gap or an implausibly fast jump.
    const elapsed = (time - accepted) / 1000;
    const delta = metres - progress.metres;
    if (delta > margin && (elapsed > 15 || delta > speed * elapsed + margin)) {
      const gap = previous && (time - previous.time) / 1000;
      if (
        !previous ||
        !gap ||
        gap > 10 ||
        Math.abs(metres - previous.metres) > speed * gap + margin
      ) {
        pending = { metres, time };
        return hold("uncertain");
      }
    }
    const arrived =
      progress.status === "tracking" &&
      elapsed <= 10 &&
      lastMatch === route.metres &&
      metres === route.metres;
    if (delta > margin || arrived)
      progress = { metres, status: "tracking", fix: input };
    else hold("tracking", input);
    lastMatch = metres;
    accepted = time;
    return progress;
  }
  return { update };
}
