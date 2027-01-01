import type { Heading, ToolSketch } from "../mapping/contract";
import { activePath, coverage } from "./coverage";
import { navigationDevice } from "./device";
import { guidance, separation, type Route } from "./guidance";
import {
  watchLocation,
  type Fix,
  type NavigationServices,
} from "./live-location";
import type { Read } from "./load";
import { navigationView } from "./navigation-view";
import type { Request } from "./solve";
import { distanceLabel } from "./stops";

interface Trip {
  read: Read;
  services: NavigationServices;
  version: string;
  route: Route;
  input: Request;
  destination?: string;
}

export function startNavigation(
  root: HTMLElement,
  map: ToolSketch,
  { read, services, version, route, input, destination }: Trip,
  close: () => void,
) {
  const session = new AbortController();
  const tracking = new AbortController();
  const view = navigationView(
    root,
    input.mode,
    destination,
    session.signal,
    close,
    services.speech?.(),
  );
  let device: ReturnType<typeof navigationDevice>;
  let display: ReturnType<ToolSketch["track"]> | undefined;
  let camera: "follow" | "overview" | "manual" = "follow";
  let facing: number | null = null;
  let match = guidance(route, input.mode);
  let viaOffset = 0;
  let latest: Fix | undefined;
  let off:
    | {
        since: number;
        passed: number;
        gap: number;
        joining: boolean;
        error?: string;
      }
    | undefined;
  let lastAttempt: Fix | undefined;
  let drawn: number | undefined;
  let busy = false;
  let expires = Infinity;

  // A turn in place only changes the marker and camera. It must never
  // advance a waypoint, repeat a voice cue or cause a route calculation.
  function showPosition() {
    if (!latest || tracking.signal.aborted || document.hidden) return;
    const heading: Heading | undefined =
      facing !== null
        ? { bearing: facing, source: "compass" }
        : latest.heading !== null
          ? { bearing: latest.heading, source: "course" }
          : undefined;
    display?.update(latest.point, heading);
    view.direction(heading);
  }

  function waiting(title: string, detail: string) {
    latest = off = undefined;
    display?.update();
    view.waiting(title, detail);
  }
  function finish(title: string, detail: string, arrived = false) {
    tracking.abort();
    latest = off = undefined;
    display?.update();
    display?.follow(false);
    view.finish(title, detail, arrived);
    if (arrived) map.fit(route.geometry);
  }
  function update(fix: Fix) {
    if (Date.now() >= expires) {
      finish("Map expired", "Reconnect and plan a new route.");
      return;
    }
    latest = fix;
    showPosition();
    view.accuracy(fix.accuracy);
    const state = match(fix.point, fix.accuracy, fix.time);
    if (state.status === "arrived") {
      const gap = separation(input.destination, route.stops.at(-1)!);
      if (gap > 25)
        finish(
          "End of route",
          "Your destination pin is " +
            distanceLabel(gap) +
            " from the path. Check the way ahead.",
          true,
        );
      else
        finish(
          "You’ve arrived",
          destination || "You reached the end of the route.",
          true,
        );
      return;
    }
    if (state.status === "on") {
      off = undefined;
      if (drawn === undefined || Math.abs(state.remaining - drawn) >= 4) {
        map.draw(
          route.stops,
          activePath(route, input.mode === "cycling", state.cursor),
        );
        drawn = state.remaining;
      }
      view.on(state);
      return;
    }
    const startGap = separation(fix.point, route.stops[0]);
    off ??= {
      since: fix.time,
      passed: state.passed,
      gap: state.gap,
      joining: false,
    };
    off.joining =
      drawn === undefined && startGap <= 250 && startGap - state.gap < 10;
    off.gap = state.gap;
    view.off(off.gap, busy, off.error, off.joining);
    // Require sustained evidence. Do not keep retrying while stationary or
    // when a single noisy reading jumps across a parallel path.
    if (
      fix.accuracy <= 30 &&
      fix.time - off.since >= 3000 &&
      (!lastAttempt ||
        (fix.time - lastAttempt.time >= 25000 &&
          separation(fix.point, lastAttempt.point) >= 35))
    )
      void reroute();
  }

  async function reroute() {
    if (busy || !off || !latest || tracking.signal.aborted) return;
    const attempt = off;
    const offset = viaOffset + attempt.passed;
    busy = true;
    lastAttempt = latest;
    view.off(attempt.gap, true);
    try {
      const next = await device.reroute({
        ...input,
        origin: latest.point,
        waypoints: input.waypoints?.slice(offset),
        tolerance: 0,
      });
      // A fix back on the original route, a suspended tab or a closed panel
      // supersedes the outstanding calculation.
      if (off !== attempt || !latest || tracking.signal.aborted) return;
      route = next;
      viaOffset = offset;
      match = guidance(route, input.mode, offset);
      drawn = undefined;
      off = undefined;
      view.resetVoice();
      map.draw(route.stops, coverage(route, input.mode === "cycling").strokes);
      if (camera === "overview") map.fit(route.geometry);
      update(latest);
    } catch (error) {
      attempt.error =
        error instanceof Error ? error.message : "Couldn’t reroute. Try again.";
    } finally {
      busy = false;
      if (off) view.off(off.gap, false, off.error, off.joining);
    }
  }

  view.reroute.onclick = () => void reroute();
  view.camera.onclick = () => {
    camera = camera === "follow" ? "overview" : "follow";
    view.follow(camera === "follow");
    display?.follow(camera === "follow");
    if (camera === "overview") map.fit(route.geometry);
  };
  async function prepare() {
    try {
      device = navigationDevice(read, version, session.signal);
      display = map.track(device.streets, () => {
        if (tracking.signal.aborted || camera === "manual") return;
        camera = "manual";
        view.follow(false);
      });
      expires = Date.parse(await device.ready);
      if (session.signal.aborted) return;
      watchLocation(services, tracking.signal, update, waiting, () =>
        finish(
          "Location blocked",
          "Allow location in your browser settings, then start navigation again.",
        ),
      );
    } catch (error) {
      if (!session.signal.aborted)
        finish(
          "Local map unavailable",
          error instanceof Error
            ? error.message
            : "Plan a new route and try again.",
        );
    }
  }
  window.addEventListener("pagehide", close, { signal: session.signal });
  services.compass?.((bearing) => {
    facing = bearing;
    showPosition();
  }, tracking.signal);
  void prepare();
  return () => {
    tracking.abort();
    session.abort();
    latest = off = undefined;
    display?.remove();
    view.remove();
  };
}
