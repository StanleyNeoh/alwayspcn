import { examples } from "./examples";

// Sample endpoints from the reviewed BBBike extract, © OpenStreetMap contributors.
// https://www.openstreetmap.org/copyright · https://opendatacommons.org/licenses/odbl/1-0/
const baseExamples: typeof examples = [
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
const riverbank =
  "6eccad8ee4cebfdf963848b556953a8d2df0d178aa1b4a187a67b723df2ac7e4";

export function connectedExamples(version: string | undefined): typeof examples {
  if (!version) return examples;
  if (version !== riverbank) return baseExamples;
  return [
    ...baseExamples,
    {
      name: "West Sengkang to Punggol",
      points: [
        [103.8725446, 1.40049],
        [103.8959371, 1.4099895],
      ],
    },
  ];
}

export function trialInfo(version: string) {
  const warning =
    version === riverbank ? " Verify cycling access in Sengkang on site." : "";
  return `Northeast shared paths · Planning only. Both modes use the same paths. Cycling access is disputed near Serangoon.${warning} Do not use for navigation.`;
}
export const trialTip =
  "Try Punggol coast with 50% score tolerance to compare shorter and connector-rich paths.";
