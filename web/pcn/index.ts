import type { LinePlugin } from "../mapping/contract";

import type { DatasetPlugin } from "../shell";
const planGroups = [
  {
    id: "CONFLICT",
    label: "Conflicting status",
    color: "#b23826",
    visible: false,
  },
  {
    id: "PCN",
    label: "URA PCN · status unknown",
    color: "#cc7400",
    visible: true,
  },
  { id: "RIR", label: "Round Island Route", color: "#8752b9", visible: false },
  {
    id: "RAIL CORRIDOR",
    label: "Rail Corridor",
    color: "#855039",
    visible: false,
  },
  {
    id: "EXISTING",
    label: "Existing cycling",
    color: "#007a98",
    visible: false,
  },
  { id: "PLANNED", label: "Planned cycling", color: "#d12b70", visible: false },
];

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
          credits: [m.supplement, m.plan?.connectors, m.plan?.cycling]
            .filter(Boolean)
            .map((item) => ({ source: item.attribution, url: item.sourceUrl })),
          presets: m.plan
            ? {
                label: "Status",
                options: [
                  {
                    label: "Existing",
                    ids: ["", "EXISTING"],
                    detail:
                      "NParks mapped tracks and URA existing cycling paths. Current access unverified.",
                  },
                  {
                    label: "Planned",
                    ids: ["PLANNED"],
                    detail:
                      "URA planned cycling paths only. The connector plan does not specify status.",
                  },
                  {
                    label: "Unverified",
                    ids: ["loop", "PCN", "RIR", "RAIL CORRIDOR"],
                    detail:
                      "Indicative routes without an explicit opening status.",
                  },
                  {
                    label: "Conflicting",
                    ids: ["CONFLICT"],
                    detail:
                      "URA marks the same cycling line both existing and planned.",
                  },
                  {
                    label: "Default",
                    ids: ["", "loop", "PCN"],
                    detail:
                      "NParks tracks and loops with URA connector alignments.",
                  },
                ],
              }
            : undefined,
          groups: [
            ...(m.supplement
              ? [
                  {
                    id: "loop",
                    label: "Indicative loop segments",
                    color: "#2674cd",
                    visible: true,
                  },
                ]
              : []),
            ...(m.plan ? planGroups : []),
          ],
          url: m.sourceUrl,
          licence: m.licence,
          licenceUrl: m.licenceUrl,
          accessed: m.accessed,
          freshness: m.freshness,
        };
      },
      describe(properties) {
        if (properties.source === "CONFLICT")
          return {
            title: "Conflicting status",
            detail:
              "URA Master Plan 2025 · Both existing and planned for the same cycling line. Access unknown. Source IDs " +
              (Array.isArray(properties.sourceIds)
                ? properties.sourceIds.join(", ")
                : properties.sourceIds),
          };
        const group = planGroups.find((g) => g.id === properties.source);
        if (group)
          return {
            title: group.label,
            detail:
              "URA Master Plan 2025 · " +
              (group.id === "PLANNED"
                ? "Planned alignment. Do not assume it is open."
                : group.id === "EXISTING"
                  ? "Existing in the cycling plan. Current access unverified."
                  : "Indicative alignment. Opening status and access unknown."),
          };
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
