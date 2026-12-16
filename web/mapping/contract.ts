import type { FeatureCollection, LineString, MultiLineString } from "geojson";
export interface Publication {
  version: string;
  data: FeatureCollection<LineString | MultiLineString>;
  source: string;
  url: string;
  /** Same licence and access date. Matches features by properties.source. */
  credits?: { source: string; url: string }[];
  /** Presets select groups by ID. An empty ID denotes the primary source. */
  presets?: {
    label: string;
    options: { label: string; ids: string[]; detail: string }[];
  };
  groups?: {
    id: string;
    visible: boolean;
    color: string;
    label: string;
  }[];
  licence: string;
  licenceUrl: string;
  accessed: string;
  freshness: "fresh" | "stale" | "expired";
}
export interface LinePlugin {
  id: string;
  name: string;
  color: string;
  load(bounds: number[], signal: AbortSignal): Promise<Publication | null>;
  describe(properties: Record<string, string | null>): {
    title: string;
    detail: string;
    evidence?: { label: string; url: string };
  };
}
