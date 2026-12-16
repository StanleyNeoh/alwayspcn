import type { Point } from "../mapping/contract";

// Trial points belong to the reviewed NParks publication. They grant no access.
export const examples: { name: string; points: [Point, Point] }[] = [
  {
    name: "Lornie",
    points: [
      [103.822176, 1.340493],
      [103.827931, 1.341192],
    ],
  },
  {
    name: "Punggol PC north",
    points: [
      [103.900053, 1.416035],
      [103.90842, 1.421093],
    ],
  },
  {
    name: "Punggol PC west",
    points: [
      [103.896169, 1.410309],
      [103.897553, 1.413172],
    ],
  },
  {
    name: "Punggol PC near TPE",
    points: [
      [103.894587, 1.408554],
      [103.894971, 1.408946],
    ],
  },
  {
    name: "Punggol Promenade",
    points: [
      [103.914026, 1.416153],
      [103.916256, 1.409878],
    ],
  },
  {
    name: "Sengkang Riverside",
    points: [
      [103.882802, 1.395584],
      [103.883999, 1.397261],
    ],
  },
  {
    name: "Sungei Serangoon",
    points: [
      [103.907851, 1.385853],
      [103.903936, 1.380626],
    ],
  },
  {
    name: "Serangoon fork",
    points: [
      [103.90409626, 1.38222675],
      [103.90409974, 1.38165542],
    ],
  },
];
