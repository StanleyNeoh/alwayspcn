import type { Point } from "./contract";
import type { Saved } from "../saved";
import { mapLink as viewLink, restoreView } from "./view";
import { Marker, type Map as Renderer } from "maplibre-gl";
import type { Panel } from "../panel";
import "./places.css";

type Place = {
  name: string;
  detail?: string;
  center: [number, number];
  source: string;
};
const points: [string, number, number][] = [
  ["Lornie trial endpoint", 103.827931, 1.341192],
  ["East Coast Park", 103.9126, 1.3008],
  ["Gardens by the Bay", 103.8636, 1.2816],
  ["Singapore Botanic Gardens", 103.8159, 1.3138],
  ["Marina Barrage", 103.8711, 1.2805],
  ["Bishan–Ang Mo Kio Park", 103.8465, 1.3633],
  ["Jurong Lake Gardens", 103.7284, 1.3344],
  ["Pasir Ris Park", 103.9515, 1.3819],
  ["Punggol Waterway Park", 103.9022, 1.4109],
  ["West Coast Park", 103.7639, 1.2931],
  ["MacRitchie Reservoir Park", 103.8347, 1.3416],
  ["Kallang Riverside Park", 103.8678, 1.3075],
  ["Fort Canning Park", 103.8466, 1.295],
  ["Labrador Nature Reserve", 103.8023, 1.2668],
  ["Merlion Park", 103.8545, 1.2868],
  ["Bedok Reservoir Park", 103.9256, 1.3394],
  ["Changi Beach Park", 103.9917, 1.3905],
];
const landmarks: Place[] = points.map(([name, lng, lat]) => ({
  name,
  center: [lng, lat],
  source: "AlwaysPCN landmarks · Approximate pin",
}));

function photonPlace(feature: unknown): Place | undefined {
  if (!feature || typeof feature !== "object") return;
  const { geometry, properties } = feature as {
    geometry?: { coordinates?: unknown };
    properties?: Record<string, unknown>;
  };
  const coords = geometry?.coordinates;
  if (!Array.isArray(coords) || properties?.countrycode !== "SG") return;
  const [lng, lat] = coords;
  if (
    !Number.isFinite(lng) ||
    !Number.isFinite(lat) ||
    lng < 103.59 ||
    lng > 104.1 ||
    lat < 1.16 ||
    lat > 1.48
  )
    return;
  const field = (key: string) => {
    const value = properties[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const street = field("street");
  const address =
    street && [field("housenumber"), street].filter(Boolean).join(" ");
  const postcode = field("postcode");
  const name = field("name") || address || postcode;
  if (!name) return;
  const value = field("osm_value");
  const kind = (value && value !== "yes" ? value : field("type"))
    .replaceAll("_", " ")
    .replace(/^./, (first) => first.toUpperCase());
  const locality = field("locality") || field("district") || field("city");
  const detail = [...new Set([kind, address, locality, postcode])]
    .filter((part) => part && part !== name && part !== "Singapore")
    .join(" · ");
  return { name, detail, center: [lng, lat], source: "Photon" };
}

function coordinates({ center: [lng, lat] }: Place) {
  return `${lat}, ${lng}`;
}

function sameLabel(a: Place, b: Place) {
  return a.name === b.name && a.detail === b.detail;
}

function photonResults(features: unknown[]) {
  const places: Place[] = [];
  for (const feature of features) {
    const place = photonPlace(feature);
    if (!place) continue;
    const duplicate = places.some(
      (other) =>
        sameLabel(other, place) && coordinates(other) === coordinates(place),
    );
    if (!duplicate) places.push(place);
  }
  return places;
}

export function mountPlaces(
  surface: HTMLElement,
  map: Renderer,
  panel: Panel,
  saved: Saved,
) {
  type Action = {
    label(at: Point): string | undefined;
    open(trigger: HTMLElement, at: Point): void;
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
    content.innerHTML = `<input type="search" autocomplete="off" aria-label="Search places" placeholder="Search Singapore" autofocus>
 <div class="providers"><select aria-label="Filter by source"><option>All sources</option><option>Local</option><option>Photon</option></select>
 <button class="remote">Search Photon</button></div>
 <section><h3>Photon</h3><p>Only send public landmark names to Photon. <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></p>
 <div class="results" aria-live="polite"></div></section>
 <section><h3>AlwaysPCN landmarks</h3><div class="results" aria-live="polite"></div></section>`;
    content.append(mapLink);
    const query = content.querySelector("input")!;
    const [external, local] = content.querySelectorAll("section");
    const [online, results] = content.querySelectorAll(".results");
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
        for (const place of places) {
          const ambiguous = places.some(
            (other) => other !== place && sameLabel(other, place),
          );
          addResult(online, place, ambiguous);
        }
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
        place.detail,
        coordinates(place),
      ]
        .filter(Boolean)
        .join(" · ");
      if (place.source === "Photon")
        content.querySelector("p")!.append(" · ", external.querySelector("a")!);
      else {
        const link = mapLink.cloneNode() as HTMLAnchorElement;
        link.href = new URL(
          "#place=" + encodeURIComponent(place.name),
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
          if (buttons.get(action) === button) action.open(trigger, [...place.center]);
        };
        buttons.set(action, button);
        options.append(button);
      };
      actions.forEach(offer);
      const save = document.createElement("button");
      save.textContent = "Save place";
      save.onclick = () => saved.save("Place", place.name, place);
      content.append(save);
      heading.focus();
      pin = new Marker({ color: "#004e40" }).setLngLat(place.center).addTo(map);
      pin.getElement().ariaLabel = "Selected place";
      map.jumpTo({ center: place.center, zoom: 15 });
    }
    function render() {
      request?.abort();
      online.replaceChildren();
      const restricted = /\d{6}|\d[.,]\d{2,}|^[\s\d.,+-]+$/.test(query.value);
      if (query.value.trim() && restricted)
        online.textContent =
          "Enter a public landmark name without coordinates or a postcode.";
      remote.disabled = !query.value.trim() || restricted;
      results.replaceChildren();
      for (const place of landmarks.filter((p) =>
        p.name.toLowerCase().includes(query.value.trim().toLowerCase()),
      )) {
        addResult(results, place);
      }
      if (!results.childElementCount)
        results.textContent = "No local matches. Try another park.";
    }
    function addResult(list: Element, place: Place, showCoordinates = false) {
      const item = document.createElement("button");
      item.textContent = place.name;
      if (place.detail || showCoordinates) {
        const detail = document.createElement("small");
        detail.textContent = [
          place.detail,
          showCoordinates && coordinates(place),
        ]
          .filter(Boolean)
          .join(" · ");
        item.append(detail);
      }
      item.onclick = () => inspect(place);
      list.append(item);
    }
    query.oninput = render;
    render();
    panel.open(content, trigger, (reason) => {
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
  saved.register("Place", (value) => {
    const place = value as Place;
    const p = place.center;
    if (
      typeof place.name !== "string" ||
      typeof place.source !== "string" ||
      !Array.isArray(p) ||
      p.length !== 2 ||
      !p.every(Number.isFinite) ||
      Math.abs(p[0]) > 180 ||
      Math.abs(p[1]) > 90
    )
      throw Error();
    open(place);
  });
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
