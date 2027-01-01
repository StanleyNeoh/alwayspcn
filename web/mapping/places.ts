import type { LocalSearch } from "./search";
import type { Point } from "./contract";
import { mapLink as viewLink, restoreView } from "./view";
import { Marker, type Map as Renderer } from "maplibre-gl";
import type { Panel } from "../panel";
import "./places.css";

import {
  landmarks,
  type Place,
  photonResults,
  coordinates,
  placeDetail,
  suggestionDetail,
} from "./landmarks";

export function mountPlaces(
  surface: HTMLElement,
  map: Renderer,
  panel: Panel,
  search: LocalSearch,
) {
  type Action = {
    label(at: Point): string | undefined;
    open(trigger: HTMLElement, at: Point, name?: string): void;
  };
  const actions = new Set<Action>();
  let offer: ((action: Action) => void) | undefined;
  const buttons = new Map<Action, HTMLButtonElement>();
  const trigger = document.createElement("button");
  trigger.className = "find-place";
  trigger.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>Search places';
  surface.append(trigger);
  function open(placeToShow?: Place) {
    const mapLink = document.createElement("a");
    mapLink.href = viewLink(map);
    mapLink.textContent = "Map link";
    mapLink.target = "_blank";
    const content = document.createElement("div");
    content.className = "places";
    content.ariaLabel = "Places";
    content.innerHTML = `<input type="search" autocomplete="off" aria-label="Search places" placeholder="Place, address or postal code" autofocus>
 <div class="providers"><select aria-label="Filter by source"><option>All sources</option><option>Local</option><option>Photon</option></select>
 <button class="remote">Search Photon</button></div>
 <section><h3>Photon</h3><p>Only send public landmark names to Photon. <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></p>
 <div class="results" aria-live="polite"></div></section>
 <section><h3>On this device</h3><div class="results" aria-live="polite"></div></section>`;
    const [external, local] = content.querySelectorAll("section");
    content.classList.add("place-search");
    const options = document.createElement("details");
    options.innerHTML = "<summary>More search options</summary>";
    const providers = content.querySelector(".providers")!;
    options.append(providers, external, mapLink);
    content.append(options);
    const query = content.querySelector("input")!;
    const online = external.querySelector(".results")!,
      results = local.querySelector(".results")!;
    const provider = content.querySelector("select")!;
    const remote = content.querySelector<HTMLButtonElement>(".remote")!;
    let request: AbortController | undefined;
    provider.onchange = () => {
      external.hidden = remote.hidden = provider.value === "Local";
      local.hidden = provider.value === "Photon";
    };
    remote.onclick = async () => {
      const controller = (request = new AbortController());
      remote.disabled = true;
      online.textContent = "Searching Photon…";
      try {
        const url = new URL(
          "https://photon.komoot.io/api/?bbox=103.59,1.16,104.10,1.48&lang=en&limit=5",
        );
        url.searchParams.set("q", query.value.trim());
        const response = await fetch(url, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(10000),
          ]),
        });
        if (!response.ok) throw Error();
        const { features } = await response.json();
        if (controller.signal.aborted) return;
        if (!Array.isArray(features)) throw Error();
        online.replaceChildren();
        const places = photonResults(features);
        for (const place of places) addResult(online, place, places);
        if (!online.childElementCount)
          online.textContent = "No Photon matches in Singapore.";
      } catch {
        if (!controller.signal.aborted)
          online.textContent = "Photon unavailable. Try again later.";
      } finally {
        if (!controller.signal.aborted) remote.disabled = false;
      }
    };
    let pin: Marker | undefined;
    const previous = { center: map.getCenter(), zoom: map.getZoom() };
    function inspect(place: Place) {
      request?.abort();
      content.innerHTML = '<h2 tabindex="-1"></h2><p></p><small></small>';
      const heading = content.querySelector("h2")!;
      heading.textContent = place.name;
      content.querySelector("p")!.textContent = place.source;
      content.querySelector("small")!.textContent = [
        placeDetail(place),
        coordinates(place),
      ]
        .filter(Boolean)
        .join(" · ");
      if (place.source === "Photon")
        content.querySelector("p")!.append(" · ", external.querySelector("a")!);
      else {
        const link = mapLink.cloneNode() as HTMLAnchorElement;
        link.href = landmarks.some((p) => p.name === place.name)
          ? new URL("#place=" + encodeURIComponent(place.name), location.href)
              .href
          : new URL(
              "#map=" + place.center[1] + "," + place.center[0] + ",15",
              location.href,
            ).href;
        link.textContent = "Place link";
        content.append(link);
      }
      const options = document.createElement("div");
      options.className = "providers";
      content.append(options);
      offer = (action) => {
        let label;
        try {
          label = action.label([...place.center]);
        } catch {
          return;
        }
        if (!label) return;
        const button = document.createElement("button");
        button.textContent = label;
        button.onclick = () => {
          if (buttons.get(action) === button)
            action.open(trigger, [...place.center], place.name);
        };
        buttons.set(action, button);
        options.append(button);
      };
      actions.forEach(offer);
      heading.focus();
      pin = new Marker({ color: "#004e40" }).setLngLat(place.center).addTo(map);
      pin.getElement().role = "img";
      pin.getElement().ariaLabel = "Selected place";
      map.jumpTo({ center: place.center, zoom: 15 });
    }
    function render() {
      request?.abort();
      online.replaceChildren();
      const restricted =
        /\d{3}\s?\d{3}|\d[.,]\d{2,}|^[\s\d.,+-]+$|#\d+-\d+|\b(?:blk|block)\s*\d/i.test(
          query.value,
        );
      if (query.value.trim() && restricted)
        online.textContent =
          "Enter a public landmark name without coordinates or a postcode.";
      remote.disabled = !query.value.trim() || restricted;
      renderLocal();
    }
    function renderLocal() {
      if (pin) return;
      results.replaceChildren();
      const places = search(query.value);
      for (const place of places) addResult(results, place, places);
      if (!results.childElementCount)
        results.textContent = search.loading
          ? "Loading places…"
          : "No local matches. Try a place, postal code or coordinates.";
    }
    function addResult(list: Element, place: Place, places: Place[]) {
      const item = document.createElement("button");
      item.textContent = place.name;
      const description = suggestionDetail(place, places);
      if (description) {
        const detail = document.createElement("small");
        detail.textContent = description;
        item.append(detail);
      }
      item.onclick = () => inspect(place);
      list.append(item);
    }
    query.oninput = render;
    render();
    const stop = search.onChange?.(renderLocal);
    panel.open(content, trigger, (reason) => {
      stop?.();
      request?.abort();
      offer = undefined;
      buttons.clear();
      if (pin) {
        pin.remove();
        if (reason === "dismiss") map.jumpTo(previous);
      }
    });
    if (placeToShow) inspect(placeToShow);
  }
  trigger.onclick = () => open();
  const params = new URLSearchParams(location.hash.slice(1));
  restoreView(map, params);
  const place = landmarks.find((p) => p.name === params.get("place"));
  if (place) {
    history.replaceState(null, "", location.pathname + location.search);
    open(place);
  }
  return (action: Action) => {
    actions.add(action);
    offer?.(action);
    return () => {
      actions.delete(action);
      const button = buttons.get(action);
      if (document.activeElement === button) trigger.focus();
      button?.remove();
      buttons.delete(action);
    };
  };
}
