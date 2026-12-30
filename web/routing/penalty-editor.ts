import {
  defaultPenalties,
  limits,
  multiplier,
  pathLabels,
  pathTypes,
  penaltyKey,
  restorePenalties,
  type PathType,
  type Penalties,
} from "./penalties";

function read(): Penalties {
  try {
    const raw = localStorage.getItem(penaltyKey);
    return restorePenalties(raw && JSON.parse(raw));
  } catch {
    return { ...defaultPenalties };
  }
}

export function penaltyEditor(root: HTMLElement, changed: () => void) {
  const values = read();
  root.innerHTML =
    '<div class="penalty-title"><strong>Road penalties</strong><button>Reset</button></div>';
  const rows = new Map<PathType, () => void>();
  function save() {
    try {
      localStorage.setItem(penaltyKey, JSON.stringify(values));
    } catch {
      /* The controls still work for this session. */
    }
    changed();
  }
  root.querySelector("button")!.onclick = () => {
    Object.assign(values, defaultPenalties);
    rows.forEach((update) => update());
    save();
  };
  for (const key of pathTypes) {
    const label = document.createElement("label");
    label.className = "penalty";
    const name = pathLabels[key];
    const slider = document.createElement("input");
    slider.type = "range";
    slider.ariaLabel = name;
    slider.min = String(limits.min);
    slider.max = String(limits.max);
    slider.step = String(limits.step);
    const amount = document.createElement("span");
    amount.setAttribute("aria-hidden", "true");
    function update() {
      slider.value = String(values[key]);
      slider.ariaValueText = amount.textContent = multiplier(values[key]);
    }
    slider.oninput = () => {
      values[key] = slider.valueAsNumber;
      update();
      save();
    };
    rows.set(key, update);
    update();
    label.append(name, slider, amount);
    root.append(label);
  }
  return values;
}
