import type { FeatureCollection, MultiLineString } from "geojson";
import type { SketchStroke } from "./contract";

export function sketchShape(
  strokes: SketchStroke[],
): FeatureCollection<MultiLineString> {
  return {
    type: "FeatureCollection",
    features: strokes.map(({ color, lines, dashed = false }) => ({
      type: "Feature",
      properties: { color, dashed },
      geometry: { type: "MultiLineString", coordinates: lines },
    })),
  };
}
