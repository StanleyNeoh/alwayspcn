import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Bike,
  Check,
  Footprints,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
  type IconNode,
} from "lucide";
import { icon } from "../icons";
import type { ToolSketch, Point } from "../mapping/contract";
import type { BrowserServices } from "../shell";
import { consent, dismiss, execute, interrupted, optIn } from "./execution";
import type { Read } from "./load";
import { MAX_STOPS, directionsRequest, fieldName } from "./stops";
import { stopInput } from "./stop-input";
import { routeResults } from "./route-results";
import { startNavigation } from "./navigation";
import type { Mode } from "./graph";
import { penaltyEditor } from "./penalty-editor";
import "./directions.css";
import "./navigation.css";

function control(name: string, shape: IconNode, run: () => void, text = false) {
  const button = document.createElement("button");
  button.title = button.ariaLabel = name;
  button.append(icon(shape));
  if (text) button.append(name);
  button.onclick = run;
  return button;
}

export function directions(
  root: HTMLElement,
  map: ToolSketch,
  read: Read,
  destination?: Point,
  services: BrowserServices = {},
  placeName?: string,
) {
  root.classList.add("directions", "singapore");
  root.innerHTML = `
    <div class="modes" role="group" aria-label="Travel mode"></div>
    <div class="itinerary"><div class="endpoints"></div></div>
    <div class="adjustments" hidden>
      <div class="penalties"></div>
      <details><summary>Calculation</summary>
        <label class="remote-option"><input type="checkbox"> Calculate on server</label>
        <small>Sends stops and preferences when you tap Calculate. Choice saved on this device.</small>
      </details>
    </div>
    <div class="route-actions"></div>
    <div class="feedback" role="status"></div>
    <div class="route-results" aria-live="polite"></div>`;
  const modes = root.querySelector<HTMLElement>(".modes")!;
  const stops = root.querySelector<HTMLElement>(".endpoints")!;
  const settings = root.querySelector<HTMLElement>(".adjustments")!;
  const server = settings.querySelector("input")!;
  const penalties = penaltyEditor(
    settings.querySelector(".penalties")!,
    changed,
  );
  const feedback = root.querySelector<HTMLElement>(".feedback")!;
  const results = root.querySelector<HTMLElement>(".route-results")!;
  const actions = root.querySelector<HTMLElement>(".route-actions")!;
  const points: (Point | undefined)[] = [undefined, destination];
  const names = new WeakMap<Point, string>();
  if (placeName && destination) names.set(destination, placeName);
  let active = 0;
  let mode: Mode = "cycling";
  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let recovery = interrupted();
  let retry = false;
  let restoreRoute: (() => void) | undefined;
  let endNavigation: (() => void) | undefined;
  server.checked = consent();
  const cycling = control("Cycling", Bike, () => switchMode("cycling"), true);
  const walking = control(
    "Walking",
    Footprints,
    () => switchMode("walking"),
    true,
  );
  const adjust = control("Route settings", SlidersHorizontal, () => {
    settings.hidden = !settings.hidden;
    adjust.ariaExpanded = String(!settings.hidden);
    actions.hidden = results.hidden = !settings.hidden;
    if (!settings.hidden)
      settings
        .querySelector<HTMLInputElement>('input[type="range"]')
        ?.focus({ preventScroll: true });
    else adjust.focus();
    restoreRoute?.();
  });
  adjust.ariaExpanded = "false";
  adjust.className = "route-settings";
  modes.append(cycling, walking, adjust);
  const apply = control("Done", Check, () => adjust.click(), true);
  apply.className = "done";
  settings.append(map.buttonPlacement, apply);
  const swap = control("Swap", ArrowDownUp, () => {
    points.reverse();
    render(points.findIndex((p) => !p));
  });
  swap.className = "swap";
  stops.after(swap);
  const add = control("Add waypoint", Plus, () => {
    points.splice(-1, 0, undefined);
    render(points.length - 2, true);
  });
  add.append("Add stop");
  add.ariaLabel = "Add stop";
  const clear = control("Clear", RotateCcw, () => {
    points.splice(0, points.length, undefined, undefined);
    render(0, true);
  });
  const cancel = control("Cancel calculation", X, () => {
    if (recovery) dismiss();
    recovery = false;
    retry = true;
    reset();
  });
  const calculate = document.createElement("button");
  calculate.className = "calculate";
  calculate.onclick = () => void calculateRoute();
  actions.append(add, clear, calculate, cancel);

  function switchMode(value: Mode) {
    if (mode === value) return;
    mode = value;
    changed();
  }
  function choose(i: number) {
    active = i;
    stops.querySelectorAll(".stop-field").forEach((row, index) => {
      row.classList.toggle("picking", i === index);
      row.querySelector("button")!.ariaPressed = String(i === index);
    });
  }
  function selected(point: Point, name?: string, keyboard = false) {
    if (endNavigation || active === -1 || !settings.hidden) return;
    if (name) names.set(point, name);
    points[active] = point;
    const next = points.findIndex((p) => !p);
    render(next, keyboard && next !== -1);
    if (name && next !== -1) map.fit(points.filter((p): p is Point => !!p));
  }
  const fields: ReturnType<typeof stopInput>[] = [];
  const stopWatching = map.search?.onChange?.(() =>
    fields.forEach((field) => field.refresh()),
  );
  function render(index: number, focus = false) {
    fields.length = 0;
    stops.replaceChildren();
    const last = points.length - 1;
    points.forEach((point, i) => {
      const label = fieldName(i, last);
      const field = stopInput(
        label,
        i,
        last,
        point,
        point && names.get(point),
        map,
        () => choose(i),
        selected,
        services.location,
      );
      fields.push(field);
      stops.append(field.row);
      if (i === 0 || i === last) return;
      const edits = document.createElement("div");
      edits.className = "via-actions";
      for (const delta of [-1, 1, 0]) {
        const next = i + delta;
        if (next === 0 || next === last) continue;
        const label = delta
          ? "Move waypoint " + i + (delta < 0 ? " up" : " down")
          : "Remove waypoint " + i;
        edits.append(
          control(label, delta < 0 ? ArrowUp : delta ? ArrowDown : X, () => {
            if (delta) [points[i], points[next]] = [points[next], points[i]];
            else points.splice(i, 1);
            render(points.findIndex((p) => !p));
          }),
        );
      }
      stops.append(edits);
    });
    choose(index);
    changed();
    if (focus)
      stops
        .querySelectorAll<HTMLInputElement>("input")
        [index]?.focus({ preventScroll: true });
  }

  function reset() {
    endNavigation?.();
    endNavigation = undefined;
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    feedback.textContent = "";
    results.replaceChildren();
    restoreRoute = undefined;
    map.draw(points);
    cycling.ariaPressed = String(mode === "cycling");
    walking.ariaPressed = String(mode === "walking");
    const ready = points.every(Boolean);
    add.hidden = !ready || points.length >= MAX_STOPS;
    clear.hidden = !points.some(Boolean);
    swap.disabled = !points.some(Boolean);
    calculate.hidden = !ready || !(server.checked || retry || recovery);
    calculate.textContent = server.checked
      ? "Calculate on server"
      : recovery
        ? "Retry on device"
        : "Find routes";
    cancel.hidden = !recovery;
    if (recovery)
      feedback.textContent =
        "Calculation interrupted. Choose your stops to retry.";
  }
  function changed() {
    retry = false;
    reset();
    // Only a deliberate press can send a trip to the server. Debounce repeated
    // edits, including changes made with arrow keys on a range control.
    if (!server.checked && !recovery && points.every(Boolean)) {
      timer = setTimeout(calculateRoute, 220);
    }
  }
  server.onchange = () => {
    const ok = optIn(server.checked);
    if (!ok) server.checked = consent();
    changed();
    if (!ok)
      feedback.textContent = "Cannot save your choice. Check browser storage.";
  };
  function revoke() {
    if (server.checked && !consent()) {
      server.checked = false;
      changed();
    }
  }
  window.addEventListener("storage", revoke);
  async function calculateRoute() {
    if (!points.every((p): p is Point => !!p)) return;
    if (recovery) dismiss();
    recovery = false;
    reset();
    calculate.hidden = true;
    cancel.hidden = false;
    const signal = (controller = new AbortController()).signal;
    const pins = points.slice();
    const input = directionsRequest(pins, mode, penalties)!;
    try {
      const data = await execute(
        read,
        input,
        signal,
        (message) => {
          if (!signal.aborted) feedback.textContent = message;
        },
        server.checked,
      );
      if (signal.aborted) return;
      feedback.textContent = "";
      cancel.hidden = true;
      const location = services.location;
      restoreRoute = routeResults(
        results,
        map,
        data,
        pins,
        mode,
        () => adjust.click(),
        location?.watchPosition
          ? (route, restore) => {
              if (endNavigation) return;
              endNavigation = startNavigation(
                root,
                map,
                {
                  read,
                  services: { ...services, location },
                  version: data.graph.version,
                  route,
                  input,
                  destination: names.get(pins.at(-1)!),
                },
                () => {
                  endNavigation?.();
                  endNavigation = undefined;
                  restore();
                },
              );
            }
          : undefined,
      );
    } catch (error) {
      if (signal.aborted) return;
      retry = true;
      reset();
      feedback.textContent =
        error instanceof Error
          ? error.message
          : "Route unavailable. Try again.";
    }
  }
  map.select((point) => selected(point));
  render(0);
  if (destination) map.fit([destination]);
  return () => {
    endNavigation?.();
    stopWatching?.();
    clearTimeout(timer);
    controller?.abort();
    window.removeEventListener("storage", revoke);
    map.draw([]);
  };
}
