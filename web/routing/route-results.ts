import { ChevronDown, Footprints, Waypoints, type IconNode } from "lucide";
import { icon } from "../icons";
import type { Point, Sketch } from "../mapping/contract";
import type { Mode } from "./graph";
import type { Calculation } from "./execution";
import { coverage } from "./coverage";
import { snappedStops, distanceLabel } from "./stops";

export function routeResults(
  root: HTMLElement,
  map: Sketch,
  data: Calculation,
  pins: Point[],
  mode: Mode,
) {
  const { routes, graph, cached } = data;
  const { source } = graph;
  const comparison = document.createElement("div");
  comparison.className = "comparison";
  const selected = document.createElement("div");
  selected.className = "route-highlights";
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
      "./api/graph?version=" + encodeURIComponent(graph.version),
    ),
  );
  details.append(summary, snaps, meta);
  const options = routes.map((route) => coverage(route, mode === "cycling"));
  const buttons = routes.map((route, index) => {
    const b = document.createElement("button");
    const distance = distanceLabel(route.metres);
    const time = document.createElement("strong");
    time.textContent = route.minutes + " min";
    const percent = document.createElement("span");
    percent.textContent = options[index].label;
    b.append(time, " " + distance + " ", percent);
    b.title = "Route " + (index + 1);
    b.onclick = () => select(index);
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
    for (const key of route.omitted)
      snaps.append(" · " + key.toUpperCase() + " preference unavailable.");
    selected.replaceChildren();
    function highlight(
      shape: IconNode,
      label: string,
      name: string,
      sections: Point[][],
    ) {
      if (!sections.length) return;
      const b = document.createElement("button");
      b.ariaLabel = label + " · " + name;
      b.title = name;
      b.ariaPressed = "false";
      b.append(icon(shape, 16), label);
      b.onclick = () => {
        const on = b.ariaPressed !== "true";
        for (const item of selected.querySelectorAll("button"))
          item.ariaPressed = String(item === b && on);
        map.draw(route.stops, route.geometry, on ? sections : []);
      };
      selected.append(b);
    }
    if (info.walkBike && info.instruction)
      highlight(
        Footprints,
        info.instruction,
        "Show walk-bike sections",
        info.walkBike,
      );
    highlight(Waypoints, "PCN", "Highlight PCN", info.highlights);
    map.draw(route.stops, route.geometry);
    map.fit(route.geometry);
  }
  comparison.append(...buttons);
  const footer = document.createElement("div");
  footer.className = "route-note";
  footer.append(notice, details);
  root.replaceChildren(comparison, selected, footer);
  select(0);
  return () => map.fit(routes[current].geometry);
}
