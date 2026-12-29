import { landmarks, type Place } from "./landmarks";

export type LocalSearch = (text: string) => Place[];

export function coordinatesPlace(text: string): Place | undefined {
  const match = text.trim().match(/^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)$/);
  if (!match) return;
  const [lat, lng] = [Number(match[1]), Number(match[2])];
  if (lng < 103.5 || lng > 104.15 || lat < 1.1 || lat > 1.55) return;
  return { name: lat + ", " + lng, source: "Coordinates", center: [lng, lat] };
}

export function decodePlaces(value: unknown): Place[] {
  if (!Array.isArray(value) || value.length > 50000)
    throw Error("Invalid place list");
  return value.map((row) => {
    if (!Array.isArray(row)) throw Error("Invalid place");
    const [name, detail, x, y] = row;
    if (
      typeof name !== "string" ||
      !name ||
      name.length > 120 ||
      typeof detail !== "string" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 103.5 ||
      x > 104.15 ||
      y < 1.1 ||
      y > 1.55
    )
      throw Error("Invalid place");
    return {
      name,
      detail,
      center: [x, y],
      source: "© OpenStreetMap contributors",
    };
  });
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/\b(?:mrt|lrt)\b/g, "station")
    .replace(/\bpcn?\b/g, "park connector")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Build once per catalogue change. Only the short ranked results reach the UI. */
export function placeSearch(
  additional: Place[] = [],
  includeTrial = false,
): LocalSearch {
  const featured = includeTrial
    ? landmarks
    : landmarks.filter((place) => place.name !== "Lornie trial endpoint");
  const index = [...featured, ...additional].map((place) => {
    const name = normalize(place.name);
    const full = name + (place.detail ? " " + normalize(place.detail) : "");
    return { place, name, full };
  });
  return (text) => {
    const at = coordinatesPlace(text);
    if (at) return [at];
    const query = normalize(text);
    if (!query) return featured;
    const keywords = query.split(" ");
    const results: { place: Place; rank: number }[] = [];
    const seen = new Set<string>();
    for (const { place, name, full } of index) {
      if (!keywords.every((word) => full.includes(word))) continue;
      const key = name + (place.detail === "Station" ? " station" : "");
      if (seen.has(key)) continue;
      seen.add(key);
      const rank =
        name === query || full === query
          ? 0
          : name.startsWith(query)
            ? 1
            : name.includes(query)
              ? 2
              : 3;
      results.push({ place, rank });
    }
    return results
      .sort(
        (a, b) => a.rank - b.rank || a.place.name.length - b.place.name.length,
      )
      .slice(0, 12)
      .map((item) => item.place);
  };
}
