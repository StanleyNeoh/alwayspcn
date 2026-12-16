import type { StyleSpecification, SymbolLayerSpecification } from "maplibre-gl";

export function streets(dark = false): StyleSpecification {
  const source = "streets";
  const label = {
    "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]],
    "text-font": ["Noto Sans Regular"],
  } satisfies SymbolLayerSpecification["layout"];
  const lettering = {
    "text-color": dark ? "#e0e9f4" : "#42546a",
    "text-halo-color": dark ? "#172232" : "#ffffff",
    "text-halo-width": 1.5,
  };
  return {
    version: 8,
    sources: {
      streets: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    layers: [
      {
        id: "land",
        type: "background",
        paint: { "background-color": dark ? "#212d3d" : "#f4f5f2" },
      },
      {
        id: "parks",
        type: "fill",
        source,
        "source-layer": "park",
        paint: { "fill-color": dark ? "#23483e" : "#c9edcf" },
      },
      {
        id: "woods",
        type: "fill",
        source,
        "source-layer": "landcover",
        filter: ["in", "class", "wood", "grass", "farmland"],
        paint: { "fill-color": dark ? "#245548" : "#b4e5c0" },
      },
      {
        id: "water",
        type: "fill",
        source,
        "source-layer": "water",
        paint: { "fill-color": dark ? "#101e30" : "#a5d7f7" },
      },
      {
        id: "rivers",
        type: "line",
        source,
        "source-layer": "waterway",
        minzoom: 12,
        paint: { "line-color": dark ? "#101e30" : "#a5d7f7", "line-width": 2 },
      },
      {
        id: "buildings",
        type: "fill",
        source,
        "source-layer": "building",
        minzoom: 15,
        paint: { "fill-color": dark ? "#303f51" : "#e2e5e7" },
      },
      {
        id: "local",
        type: "line",
        source,
        "source-layer": "transportation",
        minzoom: 13,
        filter: ["in", "class", "minor", "tertiary", "service"],
        paint: {
          "line-color": dark ? "#475870" : "#ffffff",
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1, 17, 8],
        },
      },
      {
        id: "paths",
        type: "line",
        source,
        "source-layer": "transportation",
        minzoom: 15,
        filter: ["in", "class", "path", "track"],
        paint: {
          "line-color": dark ? "#8bb7a1" : "#819d95",
          "line-width": 1.6,
          "line-dasharray": [2, 2],
        },
      },
      {
        id: "arteries",
        type: "line",
        source,
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "secondary"],
        paint: {
          "line-color": dark ? "#475870" : "#ffffff",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            10,
            1,
            13,
            3,
            17,
            12,
          ],
        },
      },
      {
        id: "highways",
        type: "line",
        source,
        "source-layer": "transportation",
        filter: ["in", "class", "motorway", "trunk"],
        paint: {
          "line-color": dark ? "#8195af" : "#aebed2",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            9,
            1,
            12,
            3,
            17,
            12,
          ],
        },
      },
      {
        id: "roads",
        type: "symbol",
        source,
        "source-layer": "transportation_name",
        minzoom: 13,
        layout: {
          ...label,
          "symbol-placement": "line",
          "text-size": 12,
          "symbol-spacing": 400,
        },
        paint: lettering,
      },
      {
        id: "districts",
        type: "symbol",
        source,
        "source-layer": "place",
        filter: [
          "in",
          "class",
          "city",
          "town",
          "suburb",
          "village",
          "neighbourhood",
        ],
        layout: {
          ...label,
          "text-size": ["match", ["get", "class"], "city", 21, "town", 16, 13],
          "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
          "text-padding": 18,
        },
        paint: lettering,
      },
    ],
  };
}

export const classic: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [{ id: "streets", type: "raster", source: "osm" }],
};
