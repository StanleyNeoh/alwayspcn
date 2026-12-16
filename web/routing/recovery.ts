import {
  journey,
  usable,
  type Fix,
  type Progress,
  type Route,
} from "./progress";
import type { Request } from "./solve";
import type { Graph } from "./graph";

export function recovery(
  route: Route,
  request: Request,
  calculate: (input: Request, pinned?: Graph) => Promise<Route>,
  render: (progress: Progress, replacement?: Route) => void,
  pinned?: Graph,
) {
  let live = journey(route, request.mode);
  let last = -Infinity;
  let departure = 0,
    count = 0;
  let attempted: "rerouting" | "failed" | "off-route" | undefined;
  let fix: Fix | undefined;
  let closed = false;
  let generation = 0;
  let eligible = pinned;

  async function reroute(origin: Fix, metres: number) {
    const token = ++generation;
    const next = {
      ...request,
      origin: origin.point,
      waypoints: request.waypoints?.filter(
        (_, i) => route.stopMetres[i + 1] > metres,
      ),
    };
    attempted = "rerouting";
    render({ metres, status: closed ? "closed" : attempted });
    try {
      const candidate = await calculate(next, pinned ? eligible : undefined);
      if (token !== generation) return;
      const replacement = journey(candidate, request.mode);
      if (
        candidate.version !== route.version ||
        (eligible && replacement.update(eligible).status === "closed")
      )
        throw Error();
      live = replacement;
      route = candidate;
      request = next;
    } catch {
      if (token !== generation) return;
      attempted = "failed";
      return render({ metres, status: closed ? "closed" : attempted });
    }
    closed = false;
    attempted = "off-route";
    count = 0;
    render(live.update(fix ?? "lost"), route);
  }

  async function update(input: Graph | Fix | "lost" | "denied") {
    if (typeof input !== "string" && "edges" in input) {
      // Publications can remove access during a trip, never restore it.
      if (!eligible) eligible = input;
      else
        eligible = {
          ...eligible,
          edges: eligible.edges.filter((edge) =>
            input.edges.some(
              (e) =>
                e.from === edge.from &&
                e.to === edge.to &&
                e.modes.includes(request.mode),
            ),
          ),
        };
      const progress = live.update(input);
      if (closed || progress.status !== "closed") return;
      closed = true;
      generation++;
      attempted = undefined;
      if (fix) return reroute(fix, progress.metres);
      return render(progress);
    }
    if (typeof input !== "string") {
      if (!Number.isFinite(input.time) || input.time <= last) return;
      if (input.time - last > 10000) count = 0;
      last = input.time;
    }
    const progress = live.update(input);
    if (closed) {
      fix = typeof input !== "string" && usable(input) ? input : undefined;
      if (!attempted && fix) return reroute(fix, progress.metres);
      return;
    }
    fix = progress.fix;
    if (progress.status === "tracking" && attempted !== "rerouting")
      attempted = undefined;
    if (
      attempted === "rerouting" ||
      (attempted && progress.status === "off-route")
    )
      return render({ ...progress, status: attempted });
    if (progress.status !== "off-route") count = 0;
    else {
      if (++count === 1) departure = last;
      if (count >= 3 && last - departure >= 8000)
        return reroute(progress.fix!, progress.metres);
    }
    render(progress);
  }
  return { update };
}
