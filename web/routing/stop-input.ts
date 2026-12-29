import {
  Circle,
  CircleDot,
  MapPin,
  LocateFixed,
  MapPinned,
  Building2,
  TrainFront,
  Trees,
  Route,
} from "lucide";
import { icon } from "../icons";
import type { Place } from "../mapping/landmarks";
import type { Point, Sketch } from "../mapping/contract";
import { coordinatesPlace } from "../mapping/search";
import { coordinates } from "./stops";

export function stopInput(
  label: string,
  index: number,
  last: number,
  location: Point | undefined,
  name: string | undefined,
  map: Sketch,
  choose: () => void,
  select: (point: Point, name?: string, keyboard?: boolean) => void,
  locate?: Geolocation,
) {
  const row = document.createElement("div");
  row.className = "stop-field";
  const marker = document.createElement("button");
  marker.className = "stop-marker";
  marker.append(
    icon(index === 0 ? CircleDot : index === last ? MapPin : Circle, 18),
    label,
  );
  marker.title = marker.ariaLabel = label + " · Pick on map";
  marker.ariaPressed = "false";
  marker.onclick = () => {
    choose();
    input.focus();
  };
  const input = document.createElement("input");
  input.type = "search";
  input.placeholder = "Search or tap map";
  input.enterKeyHint = "search";
  input.autocomplete = "off";
  input.setAttribute("role", "combobox");
  input.ariaLabel = label;
  input.setAttribute("aria-autocomplete", "list");
  input.ariaExpanded = "false";
  const committed = name ?? (location ? coordinates(location) : "");
  input.value = committed;
  const list = document.createElement("div");
  list.className = "suggestions";
  list.id = "matches-" + index;
  list.role = "listbox";
  list.ariaLabel = label + " suggestions";
  list.hidden = true;
  input.setAttribute("aria-controls", list.id);
  const message = document.createElement("div");
  message.className = "input-hint";
  message.ariaLive = "polite";
  let results: Place[] = [];
  let selected = -1;
  function close() {
    input.removeAttribute("aria-activedescendant");
    input.ariaExpanded = "false";
    input.value = committed;
    list.hidden = true;
    message.textContent = "";
    selected = -1;
  }
  function highlight(next: number) {
    selected = next;
    Array.from(list.children).forEach(
      (child, i) => (child.ariaSelected = String(selected === i)),
    );
    const active = list.children[selected];
    if (active) {
      input.setAttribute("aria-activedescendant", active.id);
      active.scrollIntoView({ block: "nearest" });
    }
  }
  function accept(place: Place) {
    close();
    choose();
    select(place.center, place.name, true);
  }
  function show() {
    const raw = input.value.trim();
    results = (map.search?.(raw) ?? []).slice(0, 4);
    list.replaceChildren();
    selected = -1;
    input.removeAttribute("aria-activedescendant");
    for (const [i, place] of results.entries()) {
      const item = document.createElement("div");
      item.role = "option";
      item.id = list.id + "-" + i;
      item.ariaSelected = "false";
      item.append(
        icon(
          place.detail === "Station"
            ? TrainFront
            : place.detail === "District"
              ? Building2
              : place.detail === "Road"
                ? Route
                : place.source === "Coordinates"
                  ? MapPinned
                  : Trees,
          17,
        ),
      );
      const copy = document.createElement("span");
      const sub = document.createElement("small");
      sub.textContent =
        place.detail ?? (place.name.endsWith(" Park") ? "Park" : "Landmark");
      copy.append(place.name);
      if (sub.textContent) copy.append(sub);
      item.append(copy);
      item.onmousedown = (e) => e.preventDefault();
      item.onclick = () => accept(place);
      list.append(item);
    }
    list.hidden = !results.length;
    input.ariaExpanded = String(!list.hidden);
    message.textContent = results.length
      ? ""
      : "No match. Try another place or tap the map.";
  }
  input.onfocus = () => {
    choose();
    input.select();
  };
  input.oninput = show;
  input.onclick = () => {
    if (!input.value) show();
  };
  input.onblur = close;
  input.onkeydown = (e) => {
    if (e.key === "Escape" && (!list.hidden || input.value !== committed)) {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.hidden) show();
      if (results.length)
        highlight(
          e.key === "ArrowDown"
            ? (selected + 1) % results.length
            : selected < 1
              ? results.length - 1
              : selected - 1,
        );
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (list.hidden) show();
      const place =
        coordinatesPlace(input.value) ?? results[Math.max(0, selected)];
      if (place) accept(place);
    }
  };
  row.append(marker, input);
  if (index === 0 && locate) {
    const here = document.createElement("button");
    here.className = "use-location";
    here.title = "Use my location";
    here.ariaLabel = here.title;
    here.append(icon(LocateFixed, 19));
    let attempt = 0;
    here.onclick = () => {
      const id = ++attempt;
      here.disabled = true;
      message.textContent = "Finding your location…";
      locate.getCurrentPosition(
        ({ coords }) => {
          if (!row.isConnected || id !== attempt) return;
          here.disabled = false;
          message.textContent = "";
          accept({
            center: [coords.longitude, coords.latitude],
            name: "My location",
            source: "Device",
          });
        },
        () => {
          if (!row.isConnected || id !== attempt) return;
          here.disabled = false;
          message.textContent =
            "Location unavailable. Choose a place or tap the map.";
        },
        { timeout: 10000 },
      );
    };
    input.addEventListener("input", () => {
      attempt++;
      here.disabled = false;
    });
    row.append(here);
  }
  row.append(list, message);
  return row;
}
