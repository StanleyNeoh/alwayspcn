import type { mountPlaces } from "./places";
import { LngLatBounds, Marker, type Map } from "maplibre-gl";
import type { Panel } from "../panel";
import type { MapTool, Point } from "./contract";

export function mountTool(
  trigger: HTMLButtonElement,
  map: Map,
  panel: Panel,
  tool: MapTool,
  register: ReturnType<typeof mountPlaces>,
) {
  trigger.className = "map-tool";
  trigger.textContent = tool.name;

  let opened = false;
  function open(returnTo: HTMLElement, at?: Point) {
    const content = document.createElement("section");
    content.className = "places map-sketch";
    content.ariaLabel = tool.name;
    panel.open(content, returnTo, () => {
      opened = false;
      map.off("style.load", paint);
      map.off("click", click);
      clear();
      dispose();
    });
    opened = true;
    const id = "sketch-" + tool.id;
    let markers: Marker[] = [];
    let highlights: Point[][] = [];
    let line: Point[] = [];
    let select: ((point: Point) => void) | undefined;
    function click(e: { lngLat: { toArray(): Point } }) {
      select?.(e.lngLat.toArray());
    }
    function clear() {
      markers.forEach((marker) => marker.remove());
      if (map.getLayer(id + "-highlight")) map.removeLayer(id + "-highlight");
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
    }
    function paint() {
      if (line.length < 2 || !map.getStyle()?.layers || map.getLayer(id))
        return;
      map.addSource(id, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { highlight: false },
              geometry: { type: "LineString", coordinates: line },
            },
            {
              type: "Feature",
              properties: { highlight: true },
              geometry: { type: "MultiLineString", coordinates: highlights },
            },
          ],
        },
      });
      map.addLayer({
        id,
        type: "line",
        source: id,
        filter: ["==", "highlight", false],
        paint: { "line-color": "#005cc3", "line-width": 6 },
        layout: { "line-join": "round" },
      });
      if (highlights.length)
        map.addLayer({
          id: id + "-highlight",
          type: "line",
          source: id,
          filter: ["==", "highlight", true],
          paint: { "line-color": "#ffcb38", "line-width": 4 },
          layout: { "line-cap": "round" },
        });
    }
    map.on("style.load", paint);
    map.on("click", click);
    const dispose = tool.open(content, {
      select(listener) {
        select = listener;
      },
      center: () => map.getCenter().toArray(),
      fit(points) {
        const bounds = new LngLatBounds();
        points.forEach((point) => bounds.extend(point));
        const phone = window.matchMedia("(max-width:720px)").matches;
        if (phone) panel.restore();
        // Fit above the visible sheet, including credits and navigation below it.
        const visibleHeight =
          content.closest("dialog")?.getBoundingClientRect().top ?? innerHeight;
        const padding = {
          top: phone ? Math.max(0, Math.min(150, Math.floor(visibleHeight) - 62)) : 80,
          left: phone ? 40 : content.offsetWidth + 84,
          right: phone ? 60 : 108,
          bottom: phone ? Math.ceil(innerHeight - visibleHeight) + 24 : 100,
        };
        if (padding.top + padding.bottom >= innerHeight) padding.bottom = 50;
        map.fitBounds(bounds, { padding, animate: false, maxZoom: 18 });
      },
      draw(points, path = [], marked = []) {
        clear();
        markers = points.flatMap((point, i) => {
          if (!point) return [];
          const element = document.createElement("div");
          element.className = "sketch-point";
          element.textContent = String(i + 1);
          const marker = new Marker({ element }).setLngLat(point).addTo(map);
          element.ariaLabel = "Point " + (i + 1);
          return marker;
        });
        line = path;
        highlights = marked;
        // The style.load listener handles initial load and style replacement.
        // Waiting for idle would hide the route while any basemap tile stalls.
        paint();
      },
    }, at);

    content.querySelector<HTMLElement>("[autofocus]")?.focus();
  }
  trigger.onclick = () => open(trigger);
  const unregister = tool.placeAction && register({ label: tool.placeAction, open });
  return () => {
    unregister?.();
    if (opened) panel.close();
    trigger.remove();
  };
}
