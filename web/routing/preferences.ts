import type { Point, Sketch } from "../mapping/contract";
import type { solve } from "./solve";

type Route = ReturnType<typeof solve>;

export function preferences(
  root: HTMLElement,
  weights: Record<string, number>,
  reset: () => void,
) {
  root.innerHTML = `
 <div class="route-options">
   <button>Prefer PCN</button><button>Neutral</button>
 </div>
 <label>Park connectors
   <input type="range" min="-1" max="1" step="0.01">
 </label>
 <div class="scale"><span>Avoid</span><strong></strong><span>Prefer</span></div>`;
  const [prefer, neutral] = root.querySelectorAll("button");
  const slider = root.querySelector("input")!;
  const value = root.querySelector("strong")!;
  function update() {
    const weight = weights.pcn ?? 0;
    slider.value = String(weight);
    value.textContent = (weight > 0 ? "+" : "") + weight;
    prefer.ariaPressed = String(weight === 1);
    neutral.ariaPressed = String(weight === 0);
  }
  function set(weight: number) {
    weights.pcn = weight;
    update();
    reset();
  }
  slider.oninput = () => set(slider.valueAsNumber);
  prefer.onclick = () => set(1);
  neutral.onclick = () => set(0);
  update();
}

export function explain(route: Route, map: Sketch, points: Point[]) {
  const detail = document.createElement("p");
  const highlights: Point[][] = [];
  let covered = 0,
    unknown = 0;
  route.segments.forEach(({ attributes, metres }, i) => {
    if (attributes.pcn === true) {
      covered += metres;
      highlights.push(route.geometry.slice(i, i + 2));
    } else if (attributes.pcn == null) unknown += metres;
  });
  detail.textContent =
    (unknown === route.metres
      ? "PCN data unavailable"
      : Math.round((covered / route.metres) * 100) + "% PCN") +
    " · " +
    Math.round(unknown) +
    " m unknown";
  for (const key of route.omitted)
    detail.append(
      ". " + key.toUpperCase() + " preference skipped until data returns.",
    );
  if (covered) {
    const toggle = document.createElement("button");
    toggle.textContent = "Highlight PCN";
    toggle.ariaPressed = "false";
    toggle.onclick = () => {
      const active = toggle.ariaPressed !== "true";
      toggle.ariaPressed = String(active);
      map.draw(points, route.geometry, active ? highlights : []);
    };
    detail.append(document.createElement("br"), toggle);
  }
  return detail;
}
