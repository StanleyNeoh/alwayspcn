import type { Place } from "./landmarks";
import type { LocalSearch } from "./search";
import type { FeatureCollection, LineString, MultiLineString } from "geojson";
export interface LayerSource {
  id: string;
  attribution: string;
  sourceUrl: string;
  accessed: string;
  modified?: string;
  checked: string;
  licence: string;
  licenceUrl: string;
  freshness: "fresh" | "stale" | "expired";
  counts: Record<string, number>;
  download?: { label: string; url: string };
}
export interface Key {
  id: string;
  visible: boolean;
  color: string;
  label: string;
  detail?: string;
  section?: string;
  dashed?: boolean;
  zoomIn?: boolean;
}
export interface Publication {
  version: string;
  data: FeatureCollection<LineString | MultiLineString>;
  /** Presets select groups by ID. An empty ID denotes the primary source. */
  presets?: {
    label: string;
    options: { label: string; ids: string[]; detail: string }[];
  };
  groups: Key[];
  /** A portable release can have independent sources, dates and licences. */
  sources: LayerSource[];
  notice?: string;
  partial?: boolean;
  places?(signal: AbortSignal): Promise<Place[]>;
  reference?: { label: string; url: string };
  freshness: "fresh" | "stale" | "expired";
}
export interface LinePlugin {
  id: string;
  name: string;
  color: string;
  // A filtered layer can return metadata with no geometries for [].
  // Passing undefined requests all groups for a shared segment link.
  initialGroups?: string[];
  load(
    bounds: number[],
    signal: AbortSignal,
    visible?: string[],
  ): Promise<Publication | null>;
  describe(properties: Record<string, string | null>): {
    title: string;
    detail: string;
    evidence?: { label: string; url: string };
  };
}

export type Point = [number, number];
/** Clockwise from north. A device can face away from its direction of travel. */
export type Heading = { bearing: number; source: "compass" | "course" };
export interface SketchStroke {
  color: string;
  lines: Point[][];
  /** Dashed strokes are drawn over solid ones. */
  dashed?: boolean;
}
export interface Sketch {
  select(listener: (point: Point) => void): void;
  center(): Point;
  search?: LocalSearch;
  /** Leave a slot empty to preserve numbering for incomplete sketches. */
  draw(points: (Point | undefined)[], strokes?: SketchStroke[]): void;
  fit(points: Point[]): void;
}
export interface ToolSketch extends Sketch {
  buttonPlacement: HTMLElement;
  /** Follow a moving point and bearing until the user adjusts the camera. */
  track(
    streets: LocalStreets,
    onManualView: () => void,
  ): {
    update(at?: Point, heading?: Heading): void;
    follow(enabled: boolean): void;
    remove(): void;
  };
}
/** A fully on-device background. Live viewport bounds must stay local. */
export type LocalStreets = (
  bounds: [number, number, number, number],
  zoom: number,
) => Promise<FeatureCollection<LineString, { kind: string; name?: string }>>;
export interface MapTool {
  id: string;
  name: string;
  /** A label makes the action available. Selecting it calls open with the point. */
  placeAction?(at: Point): string | undefined;
  open(
    content: HTMLElement,
    sketch: ToolSketch,
    at?: Point,
    name?: string,
  ): () => void;
}
export type MapContribution = MapTool | LinePlugin | PointLayer;

/** Small, manually loaded snapshots independent of the viewport. */
export interface PointLayer {
  id: string;
  name: string;
  buttonIcon?: "map-pin" | "cloud-rain";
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
