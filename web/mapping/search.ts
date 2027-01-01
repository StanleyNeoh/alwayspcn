import { landmarks, type Place } from "./landmarks";

export interface LocalSearch {
  (text: string, near?: Place["center"]): Place[];
  loading?: boolean;
  onChange?(refresh: () => void): () => void;
}

export function coordinatesPlace(text: string): Place | undefined {
  const match = text.trim().match(/^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)$/);
  if (!match) return;
  const [lat, lng] = [Number(match[1]), Number(match[2])];
  if (lng < 103.5 || lng > 104.15 || lat < 1.1 || lat > 1.55) return;
  return { name: lat + ", " + lng, source: "Coordinates", center: [lng, lat] };
}

export function decodePlaces(value: unknown): Place[] {
  if (!Array.isArray(value) || value.length > 200_000)
    throw Error("Invalid place list");
  return value.map((row) => {
    if (!Array.isArray(row)) throw Error("Invalid place");
    const [name, detail, x, y, postcode = "", address = "", aliases = ""] = row;
    if (
      typeof name !== "string" ||
      !name ||
      name.length > 120 ||
      typeof detail !== "string" ||
      detail.length > 60 ||
      typeof postcode !== "string" ||
      (postcode !== "" &&
        (!/^\d{6}$/.test(postcode) || postcode === "000000")) ||
      typeof address !== "string" ||
      address.length > 300 ||
      typeof aliases !== "string" ||
      aliases.length > 256 ||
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
      postcode,
      address,
      aliases,
      center: [x, y],
      source: "© OpenStreetMap contributors",
    };
  });
}

const abbreviations: Record<string, string> = {
  mrt: "station",
  lrt: "station",
  pc: "park connector",
  pcn: "park connector",
  rd: "road",
  ave: "avenue",
  dr: "drive",
  cres: "crescent",
  jln: "jalan",
  lor: "lorong",
  blvd: "boulevard",
  ln: "lane",
  pl: "place",
  sq: "square",
  ctr: "centre",
  center: "centre",
  ctrl: "central",
  upp: "upper",
  bt: "bukit",
  amk: "ang mo kio",
  mbs: "marina bay sands",
  ecp: "east coast park",
  cck: "choa chu kang",
  tpy: "toa payoh",
  btm: "bukit timah",
};
const abbreviation = new RegExp(
  "\\b(" + Object.keys(abbreviations).join("|") + ")\\b",
  "g",
);

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(?:blk|block) *(?=\d)/g, "")
    .replace(/\bst (?=\d)/g, "street ")
    .replace(/\bt([1-4])\b/g, "terminal $1")
    .replace(abbreviation, (word) => abbreviations[word])
    .trim();
}

// A building or a named destination is a better default for a shared
// postal code than one of the shops or bus stops at that address.
const destinations = new Set([
  "Hotel",
  "Station",
  "Airport terminal",
  "Hospital",
  "University",
  "School",
  "Library",
  "Park",
  "Zoo",
  "Sports centre",
  "Attraction",
]);
function priority(place: Place) {
  if (!place.detail) return 0;
  if (place.detail === "Mall") return 1;
  if (destinations.has(place.detail)) return 2;
  if (
    place.detail === "District" ||
    place.detail === "Road" ||
    place.detail === "Park connector"
  )
    return 3;
  if (place.detail === "Address" || place.detail === "Building") return 4;
  return place.detail === "Bus stop" ? 7 : 5;
}

type Match = { place: Place; rank: number; key: string; distance: number };

function offer(
  best: Match[],
  place: Place,
  name: string,
  rank: number,
  near?: Place["center"],
) {
  if (best.length === 12 && rank > best[11].rank) return;
  const distance = near
    ? (place.center[0] - near[0]) ** 2 + (place.center[1] - near[1]) ** 2
    : 0;
  let pos = best.length;
  while (pos > 0) {
    const other = best[pos - 1];
    if (
      other.rank < rank ||
      (other.rank === rank &&
        (other.distance < distance ||
          (other.distance === distance &&
            other.place.name.length <= place.name.length)))
    )
      break;
    pos--;
  }
  if (pos >= 12) return;
  const key =
    !place.detail || place.detail === "Park"
      ? name
      : name + "|" + place.detail + "|" + (place.postcode || place.center);
  const duplicate = best.findIndex((other) => other.key === key);
  if (duplicate >= 0) {
    if (duplicate < pos) return;
    best.splice(duplicate, 1);
  }
  best.splice(pos, 0, { place, rank, key, distance });
  if (best.length > 12) best.pop();
}

/** Index word prefixes once, so typing doesn't scan the whole country. */
function createIndex() {
  const buckets = new Map<string, number[]>();
  function add(word: string, i: number) {
    if (word.length < 2) return;
    const key = word.slice(0, 2);
    const items = buckets.get(key);
    if (!items) buckets.set(key, [i]);
    else if (items[items.length - 1] !== i) items.push(i);
  }
  const places: Place[] = [];
  const labels: string[] = [];
  const index: string[] = [];
  function include(place: Place) {
    const i = places.length;
    const name = normalize(place.name);
    const initials = ["Hospital", "University", "School", "Library"].includes(
      place.detail ?? "",
    )
      ? name
          .split(" ")
          .filter((word) => word !== "of" && word !== "the")
          .map((word) => word[0])
          .join("")
      : "";
    const full =
      place.detail === "Address" && !place.aliases
        ? " " + name + " "
        : [
            "",
            name,
            place.detail?.toLowerCase(),
            place.address && normalize(place.address),
            place.aliases && normalize(place.aliases),
            initials.length >= 3 ? initials : "",
            name.replaceAll(" ", ""),
            "",
          ].join(" ");
    for (const word of full.split(" ")) add(word, i);
    if (place.postcode) add(place.postcode, i);
    places.push(place);
    labels.push(name);
    index.push(full);
  }
  landmarks.forEach(include);
  const search: LocalSearch = (text, near) => {
    const at = coordinatesPlace(text);
    if (at) return [at];
    const raw = text.trim();
    if (!raw) return landmarks;
    if (/^[\d., +\-]+$/.test(raw) && /[.,]/.test(raw)) return [];
    const postal = raw.match(
      /\b(?:(?:singapore|sg|s)\s*\(?\s*)?(\d{3})\s?(\d{3})\b\)?/i,
    );
    const code = postal && postal[1] + postal[2];
    const query = normalize(
      (postal ? raw.replace(postal[0], "") : raw).replace(/#\d+-\d+/g, ""),
    )
      .replace(/\bstation(?: station)+\b/g, "station")
      .replace(/^station (.+)$/, "$1 station")
      .replace(
        /^(park|mall|clinic|cafe|restaurant|hospital|school|station|supermarket|food court)s$/,
        "$1",
      )
      .replace(/^libraries$/, "library");
    if (!query && !code) return [];
    const prefix = /^\d{3,5}$/.test(query);
    const compact = query.replaceAll(" ", "");
    const words = query.split(" ");
    // Keep numeric street and block numbers distinct, e.g. 1 versus 10.
    const keywords = words.map(
      (word) => " " + word + (!prefix && /^\d+$/.test(word) ? " " : ""),
    );
    const key = code || words.find((word) => word.length >= 2);
    const candidates = key ? (buckets.get(key.slice(0, 2)) ?? []) : undefined;
    const best: Match[] = [];
    for (let j = 0; j < (candidates?.length ?? places.length); j++) {
      const i = candidates ? candidates[j] : j;
      const name = labels[i];
      if (!candidates && !name.startsWith(query)) continue;
      const place = places[i];
      if (code && place.postcode !== code) continue;
      const full = index[i];
      let rank: number;
      if (
        !query ||
        name === query ||
        name === compact ||
        (query === "airport" &&
          place.detail === "Airport terminal" &&
          name.includes("airport")) ||
        (place.detail === "Station" && name + " station" === query) ||
        place.detail?.toLowerCase() === query
      ) {
        rank = 0;
      } else if (prefix && place.postcode?.startsWith(query)) {
        rank = 1;
      } else {
        if (!full.includes(keywords[0])) continue;
        if (name.replaceAll(" ", "") === compact) rank = 0;
        else if (
          query.length > 1 &&
          place.aliases &&
          place.detail !== "Address" &&
          full.includes(" " + query + " ") &&
          place.aliases.split(";").some((a) => normalize(a) === query)
        )
          rank = 0;
        else if (!keywords.every((word) => full.includes(word))) continue;
        else if (name === "the " + query || name === "our " + query) rank = 1;
        else if (
          name.startsWith(query) ||
          query.startsWith(name + " ") ||
          query.endsWith(" " + name) ||
          (name.startsWith(words[0] + " ") &&
            words.every((word) => name.includes(word)))
        )
          rank = 2;
        else if (name.includes(query)) rank = 3;
        else if (words.every((word) => name.includes(word))) rank = 4;
        else rank = 5;
      }
      // A stop can be named after a nearby landmark or mall.
      if (place.detail === "Bus stop" && !words.includes("bus")) rank += 3;
      offer(
        best,
        place,
        name,
        rank * 10 + priority(place),
        code ? undefined : near,
      );
    }
    return best.map((item) => item.place);
  };
  return { search, include };
}

export function placeSearch(places: Place[] = []) {
  const index = createIndex();
  places.forEach(index.include);
  return index.search;
}

/** Yield between batches so the map stays interactive while indexing addresses. */
export async function prepareSearch(places: Place[], signal: AbortSignal) {
  const index = createIndex();
  for (let start = 0; start < places.length; start += 2000) {
    if (start) await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) return;
    const end = Math.min(places.length, start + 2000);
    for (let i = start; i < end; i++) index.include(places[i]);
  }
  return index.search;
}
