import { coverage } from "./coverage";
import { MAX_STOPS, pickTip, snapTip, stopName, coordinates, snappedStops } from "./stops";
import { connectedVersion, singaporePlanner } from "./variant";
import { connectedExamples, trialTip, trialInfo } from "./connected";
import type { Trip } from "./restore";
import type { Saved } from "../saved";
import type { Sketch, Point } from "../mapping/contract";
import type { Mode } from "./graph";
import { type Read } from "./load";
import { execute, consent, optIn, interrupted, dismiss } from "./execution";
import { preferences, explain } from "./preferences";
import { navigate } from "./navigation";
import "./planner.css";

export function planner(
  content: HTMLElement,
  map: Sketch,
  read: Read,
  weights: Record<string, number>,
  saved: Saved,
  initial?: Trip,
  end?: Point,
  services: import("../shell").BrowserServices = {},
) {
  const connected = connectedVersion();
  const singapore = singaporePlanner();
  content.classList.add("planner");
  content.innerHTML = `
    <h2>Plan route</h2>
    <p>Separate trial sections in the northeast and Lornie. No full loop.</p>
    <div class="recovery" hidden>
      <p>Local calculation was interrupted. Choose your stops again to retry, opt into server calculation or continue using the map.</p>
    </div>
    <label><input type="checkbox"> Calculate on server</label>
    <small>Off by default. Sends stops and preferences to AlwaysPCN for this calculation only. Choice saved on this device.</small>
    <div class="route-options">
      <select aria-label="Travel mode" autofocus><option value="walking">Walking</option><option value="cycling">Cycling</option></select>
      <select aria-label="Trial section"></select>
      <button>Use Lornie example</button>
    </div>
    <small class="trial-tip">Choose a section or pick two points on one path.</small>
    <div class="endpoints"></div>
    <div class="route-options edits">
      <button>Add waypoint</button>
      <button>Use map centre</button>
      ${singapore ? "<button>Swap</button><button>Clear</button>" : ""}
    </div>
    <div class="preferences"></div>
    <label>Score tolerance
      <select class="tolerance">
        <option value="0">0%</option><option value="10">10%</option>
        <option value="20" selected>20%</option><option value="50">50%</option>
        <option value="100">100%</option>
      </select>
    </label>
    <button class="calculate">Calculate route</button>
    <button hidden>Cancel calculation</button>
    <div aria-live="polite"></div>`;
  const [example, add, center, swap, clear] =
    content.querySelectorAll("button");
  const [calculate, cancel] =
    content.querySelectorAll<HTMLButtonElement>(":scope > button");
  const mode = content.querySelector("select")!;
  const result = content.querySelector<HTMLElement>("[aria-live]")!;
  const points: (Point | undefined)[] = [undefined, end];
  const saveRoute = document.createElement("button");
  saveRoute.textContent = "Save route";
  if (saved) calculate.after(saveRoute);
  let stop: (() => void) | undefined;
  let active = 0;
  let controller: AbortController | undefined;
  const server = content.querySelector("input")!;
  server.checked = consent();
  const recovery = content.querySelector<HTMLElement>(".recovery")!;
  recovery.hidden = !interrupted();
  cancel.hidden = recovery.hidden;
  function updateLabel() {
    calculate.textContent =
      !server.checked && !recovery.hidden
        ? "Retry on device"
        : "Calculate route";
  }
  updateLabel();
  cancel.onclick = () => {
    dismiss();
    cancel.hidden = recovery.hidden = true;
    updateLabel();
    reset();
  };
  server.onchange = () => {
    reset();
    updateLabel();
    if (!optIn(server.checked)) {
      server.checked = consent();
      result.textContent = "Cannot save routing choice. Check browser storage.";
    }
  };
  function syncConsent() {
    if (!stop && server.checked && !consent()) {
      server.checked = false;
      updateLabel();
      reset();
    }
  }
  window.addEventListener("storage", syncConsent);
  const endpoints = content.querySelector<HTMLElement>(".endpoints")!;
  function choose(index: number) {
    active = index;
    add.ariaPressed = String(index === -1);
    endpoints.querySelectorAll("button[aria-pressed]").forEach((button, i) => {
      button.ariaPressed = String(index === i);
    });
  }
  function render(index: number, focus = false) {
    endpoints.replaceChildren();
    const last = points.length - 1;
    points.forEach((point, i) => {
      const button = document.createElement("button");
      const label = stopName(i, last);
      button.textContent =
        i + 1 + "  " + label + (point ? "  ·  " + coordinates(point) : "");
      button.ariaPressed = "false";
      button.onclick = () => choose(i);
      endpoints.append(button);
      if (i === 0 || i === last) return;
      const actions = document.createElement("div");
      actions.className = "route-options";
      for (const delta of [-1, 1, 0]) {
        const target = i + delta;
        const action = document.createElement("button");
        const direction = delta < 0 ? "up" : "down";
        action.textContent = delta ? "Move " + direction : "Remove";
        action.ariaLabel = delta
          ? "Move waypoint " + i + " " + direction
          : "Remove waypoint " + i;
        action.disabled = target === 0 || target === last;
        action.onclick = () => {
          if (delta) [points[i], points[target]] = [points[target], points[i]];
          else points.splice(i, 1);
          render(target, true);
        };
        actions.append(action);
      }
      endpoints.append(actions);
    });
    choose(index);
    reset();
    if (focus)
      endpoints
        .querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus();
  }
  function reset() {
    controller?.abort();
    cancel.hidden = recovery.hidden;
    result.replaceChildren();
    add.disabled = !points[0] || points.length >= MAX_STOPS;
    if (singapore) swap.disabled = !points[0] || !points.at(-1);
    saveRoute.disabled = !points[0] || !points.at(-1);
    calculate.disabled = !points[0] || !points.at(-1);
    map.draw(points);
  }
  function pick(point: Point) {
    if (stop) return;
    if (active === -1) {
      points.splice(-1, 0, point);
      render(points.length >= MAX_STOPS ? points.length - 1 : -1);
      return;
    }
    points[active] = point;
    render(active === 0 ? points.length - 1 : 0);
  }
  preferences(content.querySelector(".preferences")!, weights, reset);
  function routeWeights() {
    const current = { ...weights };
    if (singapore && mode.value === "walking") delete current.dismount;
    return current;
  }
  const saveProfile = document.createElement("button");
  saveProfile.textContent = "Save profile";
  saveProfile.onclick = () =>
    saved.save("Profile", "My profile", { weights: routeWeights() });
  if (saved) content.querySelector(".preferences")!.append(saveProfile);
  const tolerance = content.querySelector<HTMLSelectElement>(".tolerance")!;
  tolerance.onchange = reset;
  if (initial) mode.value = initial.mode;
  mode.onchange = reset;
  add.onclick = () => choose(-1);
  center.onclick = () => pick(map.center());
  const section = content.querySelector<HTMLSelectElement>(
    '[aria-label="Trial section"]',
  )!;
  const tip = content.querySelector<HTMLElement>(".trial-tip")!;
  if (singapore) {
    example.remove();
    section.remove();
    tip.textContent = snapTip;
    const intro = content.querySelector("p")!;
    intro.textContent = pickTip;
    content.classList.add("singapore");
    const actions = mode.parentElement!;
    calculate.classList.add("primary");
    actions.append(calculate);
    const presets = content.querySelector(".preferences .route-options")!;
    intro.after(
      endpoints, actions, recovery, cancel, result, presets,
      content.querySelector(".edits")!, tip,
    );
    if (saved) tip.after(saveRoute);
    const advanced = document.createElement("details");
    advanced.innerHTML = "<summary>Adjust route preferences</summary>";
    advanced.append(
      content.querySelector(".preferences")!,
      tolerance.parentElement!,
    );
    const serverLabel = server.parentElement!;
    serverLabel.className = "check";
    serverLabel.before(advanced);
    const riding = document.createElement("div");
    riding.innerHTML = `
      <label class="check"><input type="checkbox" aria-describedby="ride-tip"> Prefer riding</label>
      <small id="ride-tip">Favour paths where you can ride over sections where you must walk your bike.</small>`;
    presets.after(riding);
    const prefer = riding.querySelector("input")!;
    prefer.checked = weights.dismount < 0;
    function syncRiding() {
      riding.hidden = mode.value !== "cycling";
      if (!riding.hidden) weights.dismount = prefer.checked ? -1 : 0;
    }
    syncRiding();
    mode.onchange = prefer.onchange = () => {
      syncRiding();
      reset();
    };
    mode.removeAttribute("autofocus");
    swap.onclick = () => {
      points.reverse();
      render(0);
    };
    clear.onclick = () => {
      points.splice(0, points.length, undefined, undefined);
      render(0, true);
    };
  } else {
    const examples = connectedExamples(connected);
    for (const item of examples) section.add(new Option(item.name));
    if (connected)
      content.querySelector("p")!.textContent = trialInfo(connected);
    const selectExample = () => {
      example.textContent = "Use " + section.value + " example";
      tip.textContent = connected
        ? trialTip
        : section.value === "Serangoon fork"
          ? "Set score tolerance to 50% to compare both paths with Neutral and Prefer PCN."
          : "Choose a section or pick two points on one path.";
    };
    section.onchange = selectExample;
    selectExample();
    example.onclick = () => {
      const sample = examples[section.selectedIndex].points;
      points.splice(0, points.length, ...sample);
      render(0);
      map.fit(sample);
    };
  }
  map.select(pick);
  saveRoute.onclick = () =>
    saved.save("Route", "My route", {
      points,
      weights: routeWeights(),
      mode: mode.value,
      tolerance: tolerance.value,
    });
  if (initial) {
    points.splice(0, points.length, ...initial.points);
    tolerance.value = initial.tolerance;
    map.fit(initial.points);
  }
  render(0);
  if (singapore) endpoints.querySelector("button")!.autofocus = true;
  calculate.onclick = async () => {
    const origin = points[0],
      destination = points.at(-1);
    const waypoints = points.slice(1, -1).filter((p): p is Point => !!p);
    if (!origin || !destination) return;
    if (!recovery.hidden) dismiss();
    recovery.hidden = true;
    updateLabel();
    cancel.hidden = false;
    calculate.disabled = true;
    controller = new AbortController();
    const { signal } = controller;
    map.draw([origin, ...waypoints, destination]);
    function show(message: string) {
      if (signal.aborted) return;
      result.textContent = message;
      result.scrollIntoView({ block: "nearest" });
    }
    try {
      const request = {
        tolerance: Number(tolerance.value),
        origin,
        waypoints,
        destination,
        weights: routeWeights(),
        mode: mode.value as Mode,
      };
      const { graph, pinned, cached, routes } = await execute(
        read,
        request,
        signal,
        show,
        server.checked,
      );
      if (signal.aborted) return;
      const { source } = graph;
      const credit = document.createElement("a"),
        licence = document.createElement("a");
      credit.href = source.sourceUrl;
      credit.textContent = source.attribution;
      licence.href = source.licenceUrl;
      licence.textContent = source.licence;
      const details = document.createElement("p");
      details.append(
        graph.warning,
        " ",
        credit,
        " · ",
        licence,
        " · Accessed ",
        source.accessed,
      );
      const planningOnly =
        singapore ||
        source.id === "singapore" ||
        source.id === "northeast-shared";
      if (planningOnly) {
        const download = document.createElement("a");
        download.href = "./api/graph?version=" + graph.version;
        download.textContent = "Download graph";
        details.append(" · ", download);
      }
      const version = document.createElement("small");
      version.textContent =
        (cached ? "Cached graph " : "Graph ") + graph.version;
      const comparison = document.createElement("div");
      comparison.className = "comparison";
      const selected = document.createElement("div");
      const buttons = routes.map((route, index) => {
        const button = document.createElement("button");
        button.textContent =
          "Route " + (index + 1) + " · Score " + route.score.toFixed(1);
        const metrics = document.createElement("small");
        metrics.textContent =
          Math.round(route.metres) + " m · About " + route.minutes + " min";
        if (routes.length > 1) metrics.append(" · ", coverage(route).label);
        button.append(metrics);
        button.onclick = () => select(index);
        return button;
      });
      function select(index: number) {
        const route = routes[index];
        buttons.forEach(
          (button, i) => (button.ariaPressed = String(i === index)),
        );
        const markers = route.stops;
        const start = document.createElement("button");
        start.textContent = "Start navigation";
        start.onclick = () => {
          const plan = Array.from(content.childNodes);
          content.replaceChildren();
          map.draw(markers, route.geometry);
          stop = navigate(
            content,
            map,
            route,
            request,
            read,
            (closed, replaced) => {
              stop?.();
              stop = undefined;
              content.replaceChildren(...plan);
              if (closed || replaced) {
                reset();
                result.textContent = closed
                  ? "Path closed. Calculate a new route."
                  : "Journey changed. Calculate a new route.";
              } else map.draw(markers, route.geometry);
              syncConsent();
              (start.isConnected ? start : calculate).focus();
            },
            pinned,
            services,
          );
          content.append(details.cloneNode(true), version.cloneNode(true));
        };
        const privacy = document.createElement("small");
        privacy.textContent = pinned
          ? "Uses location while visible. Progress stays on this device."
          : "Automatic rerouting sends your current location and remaining stops to the server while enabled.";
        selected.replaceChildren(
          ...(planningOnly ? [] : [start, privacy]),
          ...(singapore
            ? snappedStops(
                [request.origin, ...waypoints, request.destination],
                markers,
              ).map((line) => {
                const row = document.createElement("small");
                row.textContent = line;
                return row;
              })
            : []),
          explain(route, map, markers, request.mode === "cycling"),
        );
        map.draw(markers, route.geometry);
        map.fit(route.geometry);
      }
      if (routes.length === 1) comparison.append(...buttons[0].childNodes);
      else
        comparison.append(
          "Lower scores match your preferences better.",
          ...buttons,
        );
      result.replaceChildren(comparison, selected, details, version);
      select(0);
      result.scrollIntoView({ block: singapore ? "start" : "nearest" });
    } catch (error) {
      show(
        error instanceof Error
          ? error.message
          : "Route unavailable. Try again.",
      );
    } finally {
      if (!signal.aborted) {
        cancel.hidden = true;
        calculate.disabled = false;
      }
    }
  };
  return () => {
    controller?.abort();
    stop?.();
    window.removeEventListener("storage", syncConsent);
    map.draw([]);
  };
}
