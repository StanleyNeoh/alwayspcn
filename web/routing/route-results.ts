import { Check, ChevronDown, Navigation, SlidersHorizontal } from "lucide";
import { icon } from "../icons";
import type { Point, Sketch } from "../mapping/contract";
import type { Mode } from "./graph";
import type { Calculation } from "./execution";
import type { Route } from "./guidance";
import { coverage } from "./coverage";
import { snappedStops, distanceLabel } from "./stops";

export function routeResults(
  root: HTMLElement,
  map: Sketch,
  data: Calculation,
  pins: Point[],
  mode: Mode,
  settings: () => void,
  navigate?: (route: Route, restore: () => void) => void,
) {
  const { routes, graph, cached } = data;
  const { source } = graph;
  const heading = document.createElement("div");
  heading.className = "route-heading";
  const title = document.createElement("strong");
  title.textContent =
    routes.length === 1 ? "Suggested route" : "Suggested routes";
  const adjust = document.createElement("button");
  adjust.append(icon(SlidersHorizontal, 16), "Adjust road penalties");
  adjust.title = "Open route settings";
  adjust.onclick = settings;
  heading.append(title, adjust);
  const comparison = document.createElement("ol");
  comparison.className = "comparison";
  comparison.ariaLabel = "Route suggestions";
  const legend = document.createElement("ul");
  legend.className = "route-legend";
  legend.ariaLabel = "Selected route legend";
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.append("Route details", icon(ChevronDown, 16));
  const notice = document.createElement("p");
  notice.textContent =
    (cached ? "Offline data. " : "") +
    "Check signs and closures before " +
    (mode === "cycling" ? "riding." : "walking.");
  const snaps = document.createElement("div");
  const meta = document.createElement("p");
  const link = (label: string, href: string) => {
    const a = document.createElement("a");
    a.textContent = label;
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  };
  meta.append(
    graph.warning ?? "",
    " ",
    link(source.attribution, source.sourceUrl),
    " · ",
    link(source.licence, source.licenceUrl),
    " · ",
    source.accessed,
    " · ",
    link(
      "Download graph",
      "/api/graph?version=" + encodeURIComponent(graph.version),
    ),
  );
  details.append(summary, snaps, meta);
  const options = routes.map((route) => coverage(route, mode === "cycling"));
  const buttons = routes.map((route, index) => {
    const item = document.createElement("li");
    const b = document.createElement("button");
    const number = document.createElement("span");
    number.className = "route-number";
    number.textContent = String(index + 1);
    const time = document.createElement("strong");
    time.textContent = route.minutes + " min";
    const distance = document.createElement("span");
    distance.textContent = distanceLabel(route.metres);
    const percent = document.createElement("span");
    percent.className = "share";
    percent.textContent = options[index].label;
    b.append(number, time, distance, percent, icon(Check, 17));
    b.ariaLabel = [
      "Route " + (index + 1),
      time.textContent,
      distance.textContent,
      percent.textContent,
    ].join(", ");
    b.onclick = () => select(index);
    item.append(b);
    comparison.append(item);
    return b;
  });
  let current = 0;
  function select(index: number) {
    current = index;
    const route = routes[index],
      info = options[index];
    buttons.forEach((b, i) => (b.ariaPressed = String(index === i)));
    snaps.replaceChildren();
    for (const text of snappedStops(pins, route.stops)) {
      const line = document.createElement("small");
      line.textContent = text;
      snaps.append(line);
    }
    snaps.append(info.description);
    legend.replaceChildren();
    for (const { color, label, dashed } of info.strokes) {
      const key = document.createElement("li");
      key.style.setProperty("--line", color);
      key.className = "line-key" + (dashed ? " dashed" : "");
      key.textContent = label;
      legend.append(key);
    }
    map.draw(route.stops, info.strokes);
    fit();
  }
  function fit() {
    map.fit(routes[current].geometry);
    if (!root.hidden) root.scrollIntoView({ block: "nearest" });
  }
  const footer = document.createElement("div");
  footer.className = "route-note";
  footer.append(notice, details);
  const start = document.createElement("button");
  start.className = "start-navigation";
  start.append(icon(Navigation, 18), "Start navigation");
  start.disabled = !navigate;
  start.onclick = () =>
    navigate?.(routes[current], () => {
      select(current);
      start.focus({ preventScroll: true });
    });
  const hint = document.createElement("small");
  hint.className = "navigation-hint";
  hint.textContent = navigate
    ? "Uses location and compass on this device. Keep this tab visible."
    : "Live navigation needs a secure browser with location access.";
  root.replaceChildren(heading, comparison, legend, start, hint, footer);
  select(0);
  return fit;
}
