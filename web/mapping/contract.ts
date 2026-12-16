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

export type Point = [number, number];
export interface Sketch {
  select(listener: (point: Point) => void): void;
  center(): Point;
  /** Leave a slot empty to preserve numbering for incomplete sketches. */
  draw(points: (Point | undefined)[], line?: Point[], highlights?: Point[][]): void;
  fit(points: Point[]): void;
}
export interface MapTool {
  id: string;
  name: string;
  /** A label makes the action available. Selecting it calls open with the point. */
  placeAction?(at: Point): string | undefined;
  open(content: HTMLElement, sketch: Sketch, at?: Point): () => void;
}
export type MapContribution = MapTool | LinePlugin | PointLayer;

/** Small, manually loaded snapshots independent of the viewport. */
export interface PointLayer {
  id: string;
  name: string;
  color: string;
  hint: string;
  snapshot(signal: AbortSignal): Promise<{
    points: { at: Point; label: string; symbol: string; color: string }[];
    summary: string;
    source: string;
    url: string;
    licenceUrl: string;
    accessed: string;
  }>;
}
