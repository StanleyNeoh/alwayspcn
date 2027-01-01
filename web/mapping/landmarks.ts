export type Place = {
  name: string;
  detail?: string;
  postcode?: string;
  address?: string;
  aliases?: string;
  center: [number, number];
  source: string;
};

export function placeDetail(place: Place) {
  return [
    place.detail,
    place.address,
    place.postcode && !place.name.endsWith(place.postcode) && place.postcode,
  ]
    .filter(Boolean)
    .join(" · ");
}
const points: [string, number, number][] = [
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
export const landmarks: Place[] = points.map(([name, lng, lat]) => ({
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

export function coordinates({ center: [lng, lat] }: Place) {
  return `${lat}, ${lng}`;
}

export function sameLabel(a: Place, b: Place) {
  return a.name === b.name && placeDetail(a) === placeDetail(b);
}

export function suggestionDetail(place: Place, results: Place[]) {
  const ambiguous = results.some((p) => p !== place && sameLabel(place, p));
  return [placeDetail(place), ambiguous && coordinates(place)]
    .filter(Boolean)
    .join(" · ");
}

export function photonResults(features: unknown[]) {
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
