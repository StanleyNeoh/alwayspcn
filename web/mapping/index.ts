import { searchCatalogues } from "./catalogues";
import { mountPoints } from "./points";
import type { MapContribution } from "./contract";
import { mountTool } from "./tool";
import { mountLines } from "./lines";
import { mountPlaces } from "./places";
import { classic, streets } from "./styles";
import { localStyle } from "./tracking";
import { Map, Marker, ScaleControl, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import "./controls.css";
import type { WorkspacePlugin } from "../shell";

export const mapping: WorkspacePlugin<MapContribution> = {
  id: "mapping",
  name: "Mapping",
  version: "0.1.0",
  mount(surface, { locate, panel, subscribe, preferences, toolbar, menu }) {
    surface.className = "mapping";
    surface.innerHTML = `
      <div class="map"></div>
      <label class="styles">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <path d="m2 8 10-5 10 5-10 5Z M2 12l10 5 10-5 M2 16l10 5 10-5"/>
        </svg>
        <span>Map style</span>
        <select aria-label="Map style"><option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="classic">Classic OSM</option>
        </select>
      </label>
      <div class="tools">
        <button class="north" title="Reset north">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 0 19 12H5Z" fill="#ed493e"/><path d="M12 24 19 12H5Z" fill="currentColor"/>
          </svg>
        </button>
        <div class="zoom">
          <button title="Zoom in"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M12 4v16"/></svg></button>
          <button title="Zoom out"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16"/></svg></button>
        </div>
        <button class="locate" title="Locate me">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>
            <path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
          </svg>
        </button>
      </div>
      <div role="status"></div>
      <div role="alert"></div>
      <div class="credit"><span><a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · </span>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></div>`;
    setWorkerUrl(new URL("/tiles.worker.js", document.baseURI).href);
    let map: Map;
    try {
      map = new Map({
        container: surface.querySelector<HTMLElement>(".map")!,
        center: [103.833, 1.336],
        zoom: 11,
        maxZoom: 18,
        attributionControl: false,
        style: streets(),
      });
    } catch {
      surface.innerHTML = `<section class="map-unavailable" role="alert">
        <h1>Map unavailable</h1>
        <p>Enable hardware acceleration or open this map in a browser with WebGL 2.</p>
        <button>Reload map</button>
      </section>`;
      surface.querySelector("button")!.onclick = () => location.reload();
      return () => surface.replaceChildren();
    }
    const alert = surface.querySelector<HTMLElement>("[role=alert]")!;
    const styles = surface.querySelector<HTMLSelectElement>("select")!;
    menu.append(styles.parentElement!);
    const credit = surface.querySelector<HTMLElement>(".credit span")!;
    const footer = surface.querySelector(".credit")!;
    const size = new ResizeObserver(() => {
      surface.style.setProperty(
        "--credit-height",
        footer.getBoundingClientRect().height + "px",
      );
    });
    size.observe(footer);
    function applyStyle() {
      alert.textContent = "";
      const tracking = map.getContainer().classList.contains("tracking");
      credit.hidden = tracking || styles.value === "classic";
      map.setStyle(
        tracking
          ? localStyle(styles.value === "dark")
          : styles.value === "classic"
            ? classic
            : streets(styles.value === "dark"),
        { diff: false },
      );
    }
    styles.onchange = () => {
      applyStyle();
      preferences.save({ style: styles.value });
    };
    const stop = preferences.onRestore(({ style }) => {
      if (
        typeof style === "string" &&
        ["light", "dark", "classic"].includes(style) &&
        styles.value !== style
      ) {
        styles.value = style;
        applyStyle();
      }
    });
    map.on("error", () => {
      alert.textContent =
        "Map tiles unavailable. Try another map style or reload.";
    });
    map.on("movestart", () => {
      alert.textContent = "";
    });
    map.addControl(new ScaleControl({ maxWidth: 85 }), "bottom-left");
    const north = surface.querySelector<HTMLButtonElement>(".north")!;
    const [plus, minus] =
      surface.querySelectorAll<HTMLButtonElement>(".zoom button");
    // Button-driven changes release follow just like gestures and keys.
    plus.onclick = (originalEvent) => map.zoomIn({}, { originalEvent });
    minus.onclick = (originalEvent) => map.zoomOut({}, { originalEvent });
    north.onclick = (originalEvent) =>
      map.resetNorthPitch({}, { originalEvent });
    function reflectView() {
      const bearing = map.getBearing();
      north.querySelector("svg")!.style.transform = `rotate(${-bearing}deg)`;
      north.hidden = Math.abs(bearing) < 0.1 && map.getPitch() < 0.1;
      north.ariaLabel = `Reset north (${Math.round(bearing)}°)`;
      plus.disabled = map.getZoom() >= map.getMaxZoom();
      minus.disabled = map.getZoom() <= map.getMinZoom();
    }
    reflectView();
    map.on("move", reflectView);
    const button = surface.querySelector<HTMLButtonElement>(".locate")!;
    const status = surface.querySelector<HTMLElement>("[role=status]")!;
    let pin: Marker | undefined;
    let locationRequest = 0;
    function switchTrackingView() {
      locationRequest++;
      pin?.remove();
      button.disabled = false;
      status.textContent = "";
      applyStyle();
    }
    let active = true;
    button.onclick = async () => {
      if (!locate) {
        status.textContent = "Location unavailable. Try HTTPS or localhost.";
        return;
      }
      const request = ++locationRequest;
      button.disabled = true;
      status.textContent = "Finding your location…";
      try {
        const { longitude, latitude } = await locate();
        if (!active || request !== locationRequest) return;
        const center: [number, number] = [longitude, latitude];
        pin ??= new Marker({
          className: "position",
          element: document.createElement("div"),
        });
        pin.getElement().role = "img";
        pin.getElement().setAttribute("aria-label", "Your location");
        pin.setLngLat(center).addTo(map);
        map.jumpTo({ center, zoom: 15 });
        status.textContent = "";
      } catch (error) {
        if (!active || request !== locationRequest) return;
        status.textContent =
          error instanceof GeolocationPositionError && error.code === 1
            ? "Allow location in browser settings and try again."
            : "Location unavailable. Try again.";
      } finally {
        if (request === locationRequest) button.disabled = false;
      }
    };
    const { search, update } = searchCatalogues(() =>
      map.getCenter().toArray(),
    );
    const register = mountPlaces(toolbar, map, panel, search);
    const cleanup = subscribe((plugin, button, settings) =>
      "open" in plugin
        ? mountTool(
            button,
            map,
            panel,
            plugin,
            register,
            search,
            switchTrackingView,
          )
        : "snapshot" in plugin
          ? mountPoints(surface, map, panel, plugin, button, settings)
          : mountLines(
              surface,
              map,
              panel,
              plugin,
              button,
              settings,
              (places) => update(plugin.id, places),
            ),
    );
    return () => {
      active = false;
      stop();
      size.disconnect();
      cleanup();
      pin?.remove();
      map.remove();
    };
  },
};
