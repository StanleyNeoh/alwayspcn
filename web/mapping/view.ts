import type { Map } from "maplibre-gl";

export function mapLink(map: Map, point = map.getCenter()) {
  const { lat, lng } = point.wrap();
  const view = [lat.toFixed(6), lng.toFixed(6), map.getZoom().toFixed(2)];
  return new URL("#map=" + view.join(","), location.href).href;
}

export function restoreView(map: Map, params: URLSearchParams) {
  const parts = params.get("map")?.split(",");
  if (parts?.length !== 3 || parts.some((part) => !part.trim())) return;
  const [lat, lng, zoom] = parts.map(Number);
  if (
    Math.abs(lat) <= 85.051129 &&
    Math.abs(lng) <= 180 &&
    zoom >= map.getMinZoom() &&
    zoom <= map.getMaxZoom()
  )
    map.jumpTo({ center: [lng, lat], zoom });
}
