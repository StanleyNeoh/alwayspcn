import { nationalMap } from "../public-map";
import { Navigation2 } from "lucide";
import { icon } from "../icons";
import type { LocalSearch } from "./search";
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
  search: LocalSearch,
) {
  trigger.className = "map-tool";
  trigger.title = trigger.ariaLabel = tool.name;
  const text = document.createElement("span");
  text.textContent = tool.name;
  trigger.append(icon(Navigation2, 19), text);

  let opened = false;
  function open(returnTo: HTMLElement, at?: Point, name?: string) {
    const content = document.createElement("section");
    content.className = "places map-sketch";
    content.ariaLabel = tool.name;
    panel.open(content, returnTo, () => {
      opened = false;
      map.off("style.load", paint);
      map.off("click", click);
      clear();
      preview(false);
      dispose();
    });
    opened = true;
    const id = "sketch-" + tool.id;
    let markers: Marker[] = [];
    let highlights: Point[][] = [];
    let line: Point[] = [];
    let previewing = false;
    function preview(active: boolean) {
      if (!nationalMap() || previewing === active) return;
      previewing = active;
      map
        .getContainer()
        .dispatchEvent(new CustomEvent("sketch-preview", { detail: active }));
    }
    let select: ((point: Point) => void) | undefined;
    function click(e: { lngLat: { toArray(): Point } }) {
      select?.(e.lngLat.toArray());
    }
    function clear() {
      markers.forEach((marker) => marker.remove());
      if (map.getLayer(id + "-highlight")) map.removeLayer(id + "-highlight");
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getLayer(id + "-halo")) map.removeLayer(id + "-halo");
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
        id: id + "-halo",
        type: "line",
        source: id,
        filter: ["==", "highlight", false],
        paint: { "line-color": "#fff", "line-width": 10 },
        layout: { "line-join": "round", "line-cap": "round" },
      });
      map.addLayer({
        id,
        type: "line",
        source: id,
        filter: ["==", "highlight", false],
        paint: {
          "line-color": nationalMap() ? "#5141d6" : "#005cc3",
          "line-width": 6,
        },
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
    const dispose = tool.open(
      content,
      {
        select(listener) {
          select = listener;
        },
        center: () => map.getCenter().toArray(),
        search,
        fit(points) {
          if (points.length === 1) {
            map.jumpTo({
              center: points[0],
              zoom: Math.min(map.getZoom(), 13),
            });
            return;
          }
          const bounds = new LngLatBounds();
          points.forEach((point) => bounds.extend(point));
          const phone = window.matchMedia("(max-width:720px)").matches;
          if (phone) panel.restore();
          // Fit above the visible sheet, including credits and navigation below it.
          const visibleHeight =
            content.closest("dialog")?.getBoundingClientRect().top ??
            innerHeight;
          // The short-screen settings sheet can cover nearly the entire map.
          // Keep the camera stable until the itinerary is visible again.
          if (phone && visibleHeight < 100) return;
          const padding = {
            top: phone
              ? Math.max(
                  0,
                  Math.min(
                    nationalMap() ? 52 : 150,
                    Math.floor(visibleHeight) - 62,
                  ),
                )
              : 80,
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
            if (nationalMap() && (i === 0 || i === points.length - 1)) {
              element.classList.add(i === 0 ? "origin" : "destination");
            } else element.textContent = String(i + 1);
            const marker = new Marker({ element }).setLngLat(point).addTo(map);
            element.role = "img";
            element.ariaLabel = element.classList.contains("origin")
              ? "From"
              : element.classList.contains("destination")
                ? "To"
                : "Point " + (i + 1);
            return marker;
          });
          line = path;
          preview(path.length > 1);
          highlights = marked;
          // The style.load listener handles initial load and style replacement.
          // Waiting for idle would hide the route while any basemap tile stalls.
          paint();
        },
      },
      at,
      name,
    );

    content.querySelector<HTMLElement>("[autofocus]")?.focus();
  }
  trigger.onclick = () => open(trigger);
  const unregister =
    tool.placeAction && register({ label: tool.placeAction, open });
  return () => {
    unregister?.();
    if (opened) panel.close();
    trigger.remove();
  };
}
