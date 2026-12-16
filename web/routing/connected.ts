import type { examples } from "./examples";

// Sample endpoints from the reviewed BBBike extract, © OpenStreetMap contributors.
// https://www.openstreetmap.org/copyright · https://opendatacommons.org/licenses/odbl/1-0/
export const connectedExamples: typeof examples = [
  {
    name: "Hougang to Punggol",
    points: [
      [103.8957388, 1.3622161],
      [103.8959371, 1.4099895],
    ],
  },
  {
    name: "Hougang to Sengkang",
    points: [
      [103.8957388, 1.3622161],
      [103.910815, 1.3885082],
    ],
  },
  {
    name: "Sengkang to Punggol",
    points: [
      [103.910815, 1.3885082],
      [103.8959371, 1.4099895],
    ],
  },
  {
    name: "Punggol coast",
    points: [
      [103.916832, 1.4088371],
      [103.9217416, 1.3978555],
    ],
  },
];
export const trialInfo =
  "Northeast shared paths · Planning only. Both modes use the same paths. Cycling access is disputed near Serangoon. Do not use for navigation.";
export const trialTip =
  "Try Punggol coast with 50% score tolerance to compare shorter and connector-rich paths.";
