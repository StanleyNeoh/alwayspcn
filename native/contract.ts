import type {
  MapTool,
  Point,
  Sketch,
  LinePlugin,
  PointLayer,
} from "../web/mapping/contract";
import type { JSX } from "react";
export type Tool = Pick<MapTool, "placeAction" | "name"> & {
  Panel: (props: { map: Sketch; at?: Point; name?: string }) => JSX.Element;
};
export type Contribution = Tool | LinePlugin | PointLayer;
export function placeActions(
  providers: Map<
    string,
    Pick<MapTool, "placeAction"> | LinePlugin | PointLayer
  >,
  point: Point,
) {
  return [...providers].flatMap(([id, provider]) => {
    if (!("placeAction" in provider)) return [];
    try {
      const label = provider.placeAction?.([...point]);
      return label ? [{ id, label }] : [];
    } catch {
      return [];
    }
  });
}

export function mapLink(site: string, [lng, lat]: Point, zoom: number) {
  const base = new URL(site);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  return new URL(
    "#map=" + [lat.toFixed(6), lng.toFixed(6), zoom.toFixed(2)].join(","),
    base,
  ).href;
}
