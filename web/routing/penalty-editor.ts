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
    return restorePenalties(
      raw
        ? JSON.parse(raw)
        : JSON.parse(localStorage.getItem("alwayspcn_adv") ?? "{}")?.weights,
    );
  } catch {
    return { ...defaultPenalties };
  }
}

export function penaltyEditor(
  root: HTMLElement,
  classified: boolean,
  changed: () => void,
) {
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
    if (
      !classified &&
      key !== "pcn" &&
      key !== "road_local" &&
      key !== "footpath"
    )
      continue;
    const label = document.createElement("label");
    label.className = "penalty";
    const name =
      !classified && key === "road_local" ? "Other paths" : pathLabels[key];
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
