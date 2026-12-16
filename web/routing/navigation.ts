import { mountGuidance } from "./voice";
import type { Sketch } from "../mapping/contract";
import { load, type Read } from "./load";
import { recovery } from "./recovery";
import { execute } from "./execution";
import type { Graph } from "./graph";
import { solve, type Request } from "./solve";
import type { Progress, Route } from "./progress";

const labels = {
  waiting: "Waiting for GPS…",
  lost: "GPS unavailable. Progress paused.",
  denied: "Location permission denied. Enable location and restart navigation.",
  uncertain: "Position or heading uncertain. Progress paused.",
  tracking: "Following route",
  "off-route": "Away from route. Progress paused.",
  failed:
    "Could not reroute. Return to the route or end navigation and plan again.",
  rerouting: "Recalculating route…",
  closed: "Path closed. Stop following this route.",
};

export function navigate(
  content: HTMLElement,
  map: Sketch,
  route: Route,
  request: Request,
  read: Read,
  exit: (closed: boolean, replaced: boolean) => void,
  pinned: Graph | undefined,
  services: import("../shell").BrowserServices = {},
) {
  const controller = new AbortController();
  const { signal } = controller;
  const live = recovery(
    route,
    request,
    async (input, graph) => {
      if (graph) return solve(graph, input);
      const result = await execute(
        read,
        input,
        AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        () => {},
        true,
      );
      return result.routes[0];
    },
    render,
    pinned,
  );
  content.innerHTML = `
    <h2>Navigation</h2>
    <button>End navigation</button>
    <div aria-live="polite"></div>
    <p></p>
    <small aria-live="assertive"></small>`;
  const end = content.querySelector("button")!;
  const status = content.querySelector<HTMLElement>("[aria-live]")!;
  const distance = content.querySelector("p")!;
  const network = content.querySelector("small")!;
  const { location, speech } = services;
  const guidance = mountGuidance(content, map, signal, speech);
  let closed = false;
  let replaced = false;
  end.onclick = () => exit(closed, replaced);
  end.focus();

  function render(progress: Progress, replacement?: Route) {
    if (signal.aborted) return;
    if (replacement) {
      route = replacement;
      replaced = true;
      map.draw(route.stops, route.geometry);
    }
    if (status.textContent !== labels[progress.status])
      status.textContent = labels[progress.status];
    guidance.render(route, progress);
    distance.textContent =
      Math.round(route.metres - progress.metres) + " m remaining";
    if (progress.status === "closed") {
      closed = true;
      distance.textContent = "";
      network.textContent = "";
      map.draw([]);
    }
  }
  render({ status: "waiting", metres: 0 });

  let watch: number | undefined;
  let timeout: number | undefined;
  let generation = 0;
  function pause() {
    generation++;
    clearTimeout(timeout);
    if (watch !== undefined) location?.clearWatch(watch);
    watch = undefined;
  }
  function foreground() {
    pause();
    if (document.hidden || !location) {
      void live.update("lost");
      return;
    }
    const token = generation;
    function lost() {
      if (token === generation) void live.update("lost");
    }
    timeout = window.setTimeout(lost, 15000);
    try {
      watch = location.watchPosition(
        ({ coords, timestamp }) => {
          if (token !== generation || Date.now() - timestamp > 15000) return;
          clearTimeout(timeout);
          timeout = window.setTimeout(lost, 15000);
          void live.update({
            point: [coords.longitude, coords.latitude],
            time: timestamp,
            accuracy: coords.accuracy,
            heading: coords.heading,
          });
        },
        (error) => {
          if (token !== generation) return;
          clearTimeout(timeout);
          void live.update(error.code === 1 ? "denied" : "lost");
        },
        { enableHighAccuracy: true, timeout: 15000 },
      );
    } catch {
      lost();
    }
  }

  let checking = false;
  async function check() {
    if (!navigator.onLine) {
      network.textContent = "Offline. Map and closure updates unavailable.";
      return;
    }
    if (checking || document.hidden) return;
    checking = true;
    try {
      const { graph, cached } = await load(
        read,
        AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        () => {},
      );
      if (!signal.aborted) {
        if (cached || !navigator.onLine) throw Error();
        network.textContent = "";
        void live.update(graph);
      }
    } catch {
      if (!signal.aborted && navigator.onLine)
        network.textContent =
          "Closure updates unavailable. Check connectivity.";
    } finally {
      checking = false;
    }
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      foreground();
      void check();
    },
    { signal },
  );
  window.addEventListener("online", check, { signal });
  window.addEventListener("offline", check, { signal });
  const poll = window.setInterval(check, 15000);
  signal.addEventListener("abort", () => {
    pause();
    clearInterval(poll);
  });
  foreground();
  void check();
  return () => controller.abort();
}
