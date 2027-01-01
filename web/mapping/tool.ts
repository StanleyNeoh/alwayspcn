import { Navigation2 } from "lucide";
import { icon } from "../icons";
import type { LocalSearch } from "./search";
import type { mountPlaces } from "./places";
import { LngLatBounds, Marker, type Map } from "maplibre-gl";
import type { Panel } from "../panel";
import type { ToolButton } from "../shell";
import type { MapTool, Point, SketchStroke } from "./contract";
import { sketchShape } from "./sketch";

export function mountTool(
  { trigger, placement }: ToolButton,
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
    let strokes: SketchStroke[] = [];
    let previewing = false;
    function preview(active: boolean) {
      if (previewing === active) return;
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
      if (map.getLayer(id + "-dashed")) map.removeLayer(id + "-dashed");
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getLayer(id + "-halo")) map.removeLayer(id + "-halo");
      if (map.getSource(id)) map.removeSource(id);
    }
    function paint() {
      if (!strokes.length || !map.getStyle()?.layers || map.getLayer(id))
        return;
      map.addSource(id, { type: "geojson", data: sketchShape(strokes) });
      map.addLayer({
        id: id + "-halo",
        type: "line",
        source: id,
        paint: { "line-color": "#fff", "line-width": 11 },
        layout: { "line-join": "round", "line-cap": "round" },
      });
      for (const dashed of [false, true])
        map.addLayer({
          id: dashed ? id + "-dashed" : id,
          type: "line",
          source: id,
          filter: ["==", ["get", "dashed"], dashed],
          paint: {
            "line-color": ["get", "color"],
            "line-width": dashed ? 8 : 6,
            ...(dashed ? { "line-dasharray": [1.5, 1] } : {}),
          },
          layout: {
            "line-join": "round",
            "line-cap": dashed ? "butt" : "round",
          },
        });
    }
    map.on("style.load", paint);
    map.on("click", click);
    const dispose = tool.open(
      content,
      {
        buttonPlacement: placement,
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
              ? Math.max(0, Math.min(52, Math.floor(visibleHeight) - 62))
              : 80,
            left: phone ? 40 : content.offsetWidth + 84,
            right: phone ? 60 : 108,
            bottom: phone ? Math.ceil(innerHeight - visibleHeight) + 24 : 100,
          };
          if (padding.top + padding.bottom >= innerHeight) padding.bottom = 50;
          map.fitBounds(bounds, { padding, animate: false, maxZoom: 18 });
        },
        draw(points, path = []) {
          clear();
          markers = points.flatMap((point, i) => {
            if (!point) return [];
            const element = document.createElement("div");
            element.className = "sketch-point";
            if (i === 0 || i === points.length - 1) {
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
          strokes = path;
          preview(strokes.length > 0);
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
