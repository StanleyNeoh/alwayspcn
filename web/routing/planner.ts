import type { Sketch, Point } from "../mapping/contract";
import type { Mode } from "./graph";
import { load, type Read } from "./load";
import { alternatives } from "./solve";
import { preferences, explain } from "./preferences";
import "./planner.css";

export function planner(
  content: HTMLElement,
  map: Sketch,
  read: Read,
  weights: Record<string, number>,
) {
  content.classList.add("planner");
  content.innerHTML = `
    <h2>Plan route</h2>
    <p>On this device · Lornie trial only</p>
    <div class="route-options">
      <select aria-label="Travel mode" autofocus><option value="walking">Walking</option><option value="cycling">Cycling</option></select>
      <button>Use Lornie example</button>
    </div>
    <p>Pick a point on the map or use the map centre.</p>
    <div class="endpoints"><button></button><button></button></div>
    <button>Use map centre</button>
    <div class="preferences"></div>
    <label>Score tolerance
      <select class="tolerance">
        <option value="0">0%</option><option value="10">10%</option>
        <option value="20" selected>20%</option><option value="50">50%</option>
        <option value="100">100%</option>
      </select>
    </label>
    <button class="calculate">Calculate route</button>
    <div aria-live="polite"></div>`;
  const [example, start, end, center, calculate] =
    content.querySelectorAll("button");
  const mode = content.querySelector("select")!;
  const result = content.querySelector<HTMLElement>("[aria-live]")!;
  const points: (Point | undefined)[] = [undefined, undefined];
  let active = 0;
  let controller: AbortController | undefined;
  function choose(index: number) {
    active = index;
    [start, end].forEach((button, i) => {
      button.ariaPressed = String(active === i);
      const point = points[i];
      button.textContent =
        (i === 0 ? "1  Start" : "2  End") +
        (point
          ? "  ·  " + point[1].toFixed(5) + ", " + point[0].toFixed(5)
          : "");
    });
  }
  function reset() {
    controller?.abort();
    result.replaceChildren();
    calculate.disabled = !points[0] || !points[1];
    map.draw(points.flatMap((p) => (p ? [p] : [])));
  }
  function pick(point: Point) {
    points[active] = point;
    choose(active === 0 ? 1 : 0);
    reset();
  }
  preferences(content.querySelector(".preferences")!, weights, reset);
  const tolerance = content.querySelector<HTMLSelectElement>(".tolerance")!;
  tolerance.onchange = reset;
  mode.onchange = reset;
  start.onclick = () => choose(0);
  end.onclick = () => choose(1);
  center.onclick = () => pick(map.center());
  example.onclick = () => {
    const sample: Point[] = [
      [103.822176, 1.340493],
      [103.827931, 1.341192],
    ];
    points.splice(0, 2, ...sample);
    choose(0);
    reset();
    map.fit(sample);
  };
  map.select(pick);
  choose(0);
  reset();
  calculate.onclick = async () => {
    const [origin, destination] = points;
    if (!origin || !destination) return;
    calculate.disabled = true;
    controller = new AbortController();
    const { signal } = controller;
    map.draw([origin, destination]);
    function show(message: string) {
      if (signal.aborted) return;
      result.textContent = message;
      result.scrollIntoView({ block: "nearest" });
    }
    try {
      const { graph, cached } = await load(read, signal, show);
      if (signal.aborted) return;
      const routes = alternatives(graph, {
        tolerance: Number(tolerance.value),
        origin,
        destination,
        weights,
        mode: mode.value as Mode,
      });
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
        button.append(metrics);
        button.onclick = () => select(index);
        return button;
      });
      function select(index: number) {
        const route = routes[index];
        buttons.forEach(
          (button, i) => (button.ariaPressed = String(i === index)),
        );
        const markers = [route.geometry[0], route.geometry.at(-1)!];
        selected.replaceChildren(explain(route, map, markers));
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
      result.scrollIntoView({ block: "nearest" });
    } catch (error) {
      show(
        error instanceof Error
          ? error.message
          : "Route unavailable. Try again.",
      );
    } finally {
      if (!signal.aborted) calculate.disabled = false;
    }
  };
  return () => {
    controller?.abort();
    map.draw([]);
  };
}
