import {
  Marker,
  type Map,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import type { LocalStreets, Point, ToolSketch } from "./contract";

/** No external tiles or fonts. The local worker supplies all map geometry. */
export function localStyle(dark: boolean): StyleSpecification {
  return {
    version: 8,
    sources: {
      nearby: {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      },
    },
    layers: [
      {
        id: "land",
        type: "background",
        paint: { "background-color": dark ? "#1c302e" : "#e8efeb" },
      },
      {
        id: "roads",
        type: "line",
        source: "nearby",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "match",
            ["get", "kind"],
            "pcn",
            dark ? "#598b7a" : "#a7d5bb",
            ["footpath", "cycling_path"],
            dark ? "#44625f" : "#cad8d1",
            dark ? "#506966" : "#ffffff",
          ],
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            11,
            1,
            17,
            [
              "match",
              ["get", "kind"],
              "road_major",
              17,
              "road_secondary",
              13,
              "road_local",
              8,
              "pcn",
              5,
              2.5,
            ],
          ],
        },
      },
      {
        id: "names",
        type: "symbol",
        source: "nearby",
        minzoom: 13,
        filter: ["has", "name"],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["sans-serif"],
          "symbol-placement": "line",
          "symbol-spacing": 420,
          "text-size": 12,
          "text-offset": [0, -1.2],
        },
        paint: {
          "text-color": dark ? "#e0eae6" : "#52695f",
          "text-halo-color": dark ? "#1c302e" : "#ffffff",
          "text-halo-width": 1.5,
        },
      },
    ],
  };
}

export function trackPosition(
  map: Map,
  panel: HTMLElement,
  streets: LocalStreets,
  onManualView: () => void,
  switchView: () => void,
): ReturnType<ToolSketch["track"]> {
  const container = map.getContainer();
  const previous = {
    center: map.getCenter(),
    padding: map.getPadding(),
    zoom: map.getZoom(),
    pitch: map.getPitch(),
    bearing: map.getBearing(),
  };
  let removed = false;
  let revision = 0;
  let drawn: { bounds: Parameters<LocalStreets>[0]; zoom: number } | undefined;
  async function background() {
    const source = map.getSource<GeoJSONSource>("nearby");
    if (!source || removed) return;
    const zoom = Math.floor(map.getZoom());
    const view = map.getBounds();
    if (
      drawn &&
      zoom === drawn.zoom &&
      view.getWest() >= drawn.bounds[0] &&
      view.getSouth() >= drawn.bounds[1] &&
      view.getEast() <= drawn.bounds[2] &&
      view.getNorth() <= drawn.bounds[3]
    )
      return;
    const padding = zoom < 16 ? 0.2 : 0.5;
    const dx = (view.getEast() - view.getWest()) * padding;
    const dy = (view.getNorth() - view.getSouth()) * padding;
    // Pad the view so small movements reuse already drawn street geometry.
    const bounds: Parameters<LocalStreets>[0] = [
      view.getWest() - dx,
      view.getSouth() - dy,
      view.getEast() + dx,
      view.getNorth() + dy,
    ];
    drawn = { bounds, zoom };
    const id = ++revision;
    try {
      const data = await streets(bounds, zoom);
      if (!removed && id === revision) source.setData(data);
    } catch {
      // The tool handles graph errors and can still display its own route.
      if (id === revision) drawn = undefined;
    }
  }
  const load = map.on("style.load", () => {
    drawn = undefined;
    void background();
  });
  const move = map.on("moveend", () => void background());
  container.classList.add("tracking");
  switchView();
  const dot = document.createElement("div");
  dot.className = "moving-position";
  dot.role = "img";
  dot.ariaLabel = "Live location";
  const marker = new Marker({
    element: dot,
    rotationAlignment: "map",
    pitchAlignment: "viewport",
  });
  let point: Point | undefined;
  let bearing: number | undefined;
  let following = true;
  let first = true;
  // Move the camera's pivot into the exposed map. With a one-off offset,
  // resetting north or zooming can swing the marker underneath the panel.
  function visibleArea() {
    const sheet = panel.getBoundingClientRect();
    const view = container.getBoundingClientRect();
    const bottomSheet = sheet.width > view.width * 0.75;
    return {
      top: 0,
      right: 0,
      left: bottomSheet ? 0 : Math.max(0, sheet.right - view.left),
      bottom: bottomSheet ? Math.max(0, view.bottom - sheet.top) : 0,
    };
  }
  let padding = visibleArea();
  function center(turning = false) {
    if (!following || !point || removed) return;
    map.easeTo({
      center: point,
      padding,
      zoom: 16.5,
      pitch: 0,
      // Hold the last angle when the GPS course drops out at a stop.
      bearing: bearing ?? (first ? 0 : map.getBearing()),
      // The compass already interpolates angles on animation frames.
      duration: first || turning ? 0 : 300,
    });
    first = false;
  }
  function manualView() {
    following = false;
    onManualView();
  }
  // A single wheel tick may be applied on a later frame, without an
  // originalEvent on movestart. Release follow before the zoom starts.
  const wheel = map.on("wheel", ({ originalEvent }) => {
    if (originalEvent.deltaY) manualView();
  });
  const manual = map.on("movestart", ({ originalEvent }) => {
    if (
      !originalEvent ||
      originalEvent.type === "resize" ||
      originalEvent.type === "orientationchange"
    )
      return;
    manualView();
  });
  const resize = new ResizeObserver(() => {
    padding = visibleArea();
    center();
  });
  resize.observe(panel);
  resize.observe(container);
  return {
    update(at, heading) {
      const turning = at === point;
      point = at;
      bearing = heading?.bearing;
      if (!point) {
        marker.remove();
        return;
      }
      dot.classList.toggle("has-heading", bearing !== undefined);
      dot.classList.toggle("has-compass", heading?.source === "compass");
      if (!turning) marker.setLngLat(point);
      marker.setRotation(bearing ?? 0);
      if (!dot.isConnected) marker.addTo(map);
      center(turning);
    },
    follow(enabled) {
      following = enabled;
      first = true;
      if (enabled) center();
      // Route overview and arrival fit their own bounds around the sheet.
      else map.setPadding(previous.padding);
    },
    remove() {
      if (removed) return;
      removed = true;
      following = false;
      resize.disconnect();
      wheel.unsubscribe();
      manual.unsubscribe();
      load.unsubscribe();
      move.unsubscribe();
      marker.remove();
      // Restore the planning camera before reconnecting online map sources.
      map.stop();
      map.jumpTo(previous);
      container.classList.remove("tracking");
      switchView();
    },
  };
}
