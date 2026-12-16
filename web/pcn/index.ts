import type { LinePlugin } from "../mapping/contract";

import type { DatasetPlugin } from "../shell";
export const pcn: DatasetPlugin<LinePlugin> = {
  id: "pcn-overlay",
  version: "0.1.0",
  dataset: "pcn",
  contribute(read) {
    return {
      id: "pcn",
      name: "Park connectors",
      color: "#00966c",
      async load([w, s, e, n], signal) {
        const bounds = [
          Math.max(w, 103.5),
          Math.max(s, 1.1),
          Math.min(e, 104.15),
          Math.min(n, 1.55),
        ];
        if (bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) return null;
        const response = await read(
          new URLSearchParams({ bbox: bounds.join(",") }),
          signal,
        );
        if (!response.ok) throw Error();
        const { metadata: m, features } = await response.json();
        if (
          m.schema !== "pcn.v1" ||
          !["fresh", "stale", "expired"].includes(m.freshness)
        )
          throw Error();
        return {
          version: m.version,
          data: { type: "FeatureCollection", features },
          source: m.attribution,
          supplement: m.supplement && {
            id: "loop",
            source: m.supplement.attribution,
            url: m.supplement.sourceUrl,
            color: "#2674cd",
            label: "Indicative loop segments",
          },
          url: m.sourceUrl,
          licence: m.licence,
          licenceUrl: m.licenceUrl,
          accessed: m.accessed,
          freshness: m.freshness,
        };
      },
      describe(properties) {
        if (properties.source === "loop")
          return {
            title: properties.name || "Park Connector Loop",
            detail:
              "Indicative NParks loop" +
              (properties.pathType ? " · " + properties.pathType : "") +
              " · Walking unknown · Cycling unknown",
          };
        const permission = (flag: unknown) =>
          flag === "Y" ? "allowed" : flag === "N" ? "prohibited" : "unknown";
        return {
          title: properties.name || "Unnamed connector",
          detail:
            (properties.pathType ? properties.pathType + " · " : "") +
            "NParks reports · Walking " +
            permission(properties.walking) +
            " · Cycling " +
            permission(properties.cycling),
        };
      },
    };
  },
};
