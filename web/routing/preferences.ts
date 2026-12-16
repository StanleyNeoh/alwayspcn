import { coverage } from "./coverage";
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

export function explain(
  route: Route,
  map: Sketch,
  points: Point[],
  cycling: boolean,
) {
  const detail = document.createElement("p");
  const { description, highlights, walkBike, instruction } = coverage(
    route,
    cycling,
  );
  detail.textContent = description;
  for (const key of route.omitted)
    detail.append(
      ". " + key.toUpperCase() + " preference skipped until data returns.",
    );
  const toggles: HTMLButtonElement[] = [];
  function addToggle(label: string, sections: Point[][]) {
    if (!sections.length) return;
    const toggle = document.createElement("button");
    toggle.textContent = label;
    toggles.push(toggle);
    toggle.ariaPressed = "false";
    toggle.onclick = () => {
      const active = toggle.ariaPressed !== "true";
      for (const button of toggles)
        button.ariaPressed = String(button === toggle && active);
      map.draw(points, route.geometry, active ? sections : []);
    };
    detail.append(document.createElement("br"), toggle);
  }
  addToggle("Highlight PCN", highlights);
  if (instruction && walkBike) {
    detail.append(document.createElement("br"), instruction);
    addToggle("Show walk-bike sections", walkBike);
  }
  return detail;
}
