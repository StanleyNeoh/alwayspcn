import type { Graph, Mode } from "./graph";

// Each eligible metre has exactly one multiplier. They change route ranking,
// never the measured length, estimated travel time or access flags.
export const defaultPenalties = {
  pcn: 0.5,
  cycling_path: 1,
  footpath: 3,
  road_local: 2.5,
  road_secondary: 2.2,
  road_major: 2.5,
} as const;

export type PathType = keyof typeof defaultPenalties;
export type Penalties = Record<PathType, number>;
export const pathTypes = Object.keys(defaultPenalties) as PathType[];
export const pathLabels: Record<PathType, string> = {
  pcn: "Park connectors",
  cycling_path: "Cycling paths",
  footpath: "Footpaths",
  road_local: "Local roads",
  road_secondary: "Secondary roads",
  road_major: "Major roads",
};
export const limits = { min: 0.1, max: 5, step: 0.05 };
export const penaltyKey = "alwayspcn.penalties.v1";

// A current release must support every slider. A pinned graph from the
// earlier trial can still use the three categories encoded by its flags.
export function classifiedNetwork(graph: Graph) {
  const classes = graph.compact?.pathTypes;
  return (
    graph.source?.id === "singapore" &&
    !!classes &&
    classes.length === pathTypes.length - 1 &&
    pathTypes.every((key) => key === "pcn" || classes.includes(key))
  );
}

function valid(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= limits.min &&
    value <= limits.max &&
    Math.abs(value * 20 - Math.round(value * 20)) < 1e-7
  );
}

export function isPenalties(value: unknown): value is Penalties {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const settings = value as Partial<Penalties>;
  return (
    Object.keys(settings).length === pathTypes.length &&
    pathTypes.every(
      (key) => Object.hasOwn(settings, key) && valid(settings[key]),
    )
  );
}

// Import matching keys from the original local settings. The former future
// network and synthetic bridge factors cannot enable travel on absent paths.
export function restorePenalties(value: unknown): Penalties {
  const settings: Penalties = { ...defaultPenalties };
  if (value && typeof value === "object") {
    const input = value as Partial<Penalties>;
    for (const key of pathTypes)
      if (valid(input[key])) settings[key] = input[key];
  }
  return settings;
}

export function multiplier(value: number) {
  return value.toFixed(2) + "×";
}

/** Each class owns four slots for (PCN, dismount) metadata in bits 4 and 5.
 * Old trial graphs have no class bits. Unknown paths use the local-road rate. */
export function rateTable(
  classes: readonly string[] | undefined,
  mode: Mode,
  values: Penalties,
) {
  if (!isPenalties(values)) throw Error("Invalid road penalties.");
  return (classes ?? ["road_local"]).flatMap((key) => {
    if (!Object.hasOwn(defaultPenalties, key))
      throw Error("Unknown network path type.");
    const base = values[key as PathType];
    return [
      base,
      values.pcn,
      mode === "cycling" ? values.footpath : base,
      mode === "cycling" ? values.footpath : values.pcn,
    ];
  });
}
