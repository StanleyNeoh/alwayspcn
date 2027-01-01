import { ChevronRight, Puzzle } from "lucide";
import { icon } from "./icons";
import type { ToolButton } from "./shell";

export const mapButtonLimit = 2;

// Keep preferences for suspended tools. They can return to an empty slot
// without displacing a button someone explicitly put on the map.
export function placeButton(
  pins: string[],
  shown: string[],
  buttons: ReadonlyMap<string, ToolButton>,
  id: string,
  choice: string,
) {
  const next = shown.filter((key) => key !== id);
  if (choice === "map" && next.length < mapButtonLimit) next.push(id);
  if (choice.startsWith("replace:")) {
    const index = next.indexOf(choice.slice(8));
    if (index === -1) return pins;
    next[index] = id;
  }
  return next.concat(pins.filter((key) => !buttons.has(key)));
}

export function toolLink(name: string, button: ToolButton) {
  const open = document.createElement("button");
  open.className = "open-tool";
  open.ariaLabel = "Open " + name;
  open.append(
    button.trigger.querySelector("svg")?.cloneNode(true) ?? icon(Puzzle),
    name,
    icon(ChevronRight, 16),
  );
  open.onclick = () => button.trigger.click();
  return open;
}

/** Both the Plugins panel and the tool itself edit the same saved button. */
export function buttonPlacement(
  id: string,
  name: (id: string) => string,
  shown: string[],
  change: (choice: string) => void,
) {
  const select = document.createElement("select");
  select.dataset.tool = id;
  select.className = "placement";
  select.ariaLabel = name(id) + " button";
  const onMap = shown.includes(id);
  if (onMap || shown.length < mapButtonLimit) {
    select.add(new Option("On map", "map"));
  } else {
    const group = document.createElement("optgroup");
    group.label = "Show on map";
    for (const other of shown)
      group.append(new Option("Replace " + name(other), "replace:" + other));
    select.append(group);
  }
  select.add(new Option("Menu only", "menu"));
  select.value = onMap ? "map" : "menu";
  select.dataset.placement = select.value;
  select.onchange = () => change(select.value);
  return select;
}
