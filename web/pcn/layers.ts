import type { Key, LayerSource, Publication } from "../mapping/contract";

const connector = "#00845e";
const cycle = "#176ac5";
const osmConnector =
  "OpenStreetMap identifies these paths as park connectors by name, tag or route membership.";
const reference = {
  label: "PCN and Cycling Paths Singapore",
  url: "https://pcncyclingsingapore.wordpress.com/",
};

function group(
  id: string,
  label: string,
  color: string,
  section: string,
  visible = false,
  dashed = false,
): Key {
  return { id, label, color, section, visible, dashed };
}

const everyday = "Connectors & paths";
const corridors = "Loops & corridors";
const outlook = "Plans & access";
const context = "Street context";
const guide = "Community map";
const trails = "Mountain bike trails";
const keys = [
  group("", "Park connectors", connector, everyday, true),
  group("lta", "Cycling paths", cycle, everyday, true),
  group("park", "Park tracks", "#4d8e32", everyday, true),
  {
    ...group("osm-pcn", "OSM connectors", connector, everyday, true),
    detail: osmConnector,
  },
  group("osm-cycle", "OSM cycleways", cycle, everyday, true),
  group("loop", "Connector loops", "#0b8194", corridors, true),
  group("RIR", "Round Island Route", "#7952ad", corridors, true),
  group("RAIL CORRIDOR", "Rail Corridor", "#a06522", corridors, true),
  group("existing", "Reviewed PCN · existing", connector, corridors, true),
  group("roads", "Major roads", "#9f593d", context),
  group("streets", "Local streets", "#5f6575", context),
  group("service", "Service roads", "#837155", context),
  group("EXISTING", "URA existing cycling", "#a03370", outlook, true),
  group("PLANNED", "URA planned cycling", "#ac4476", outlook, false, true),
  group("PCN", "Indicative PCN", "#b46108", outlook, false, true),
  group("planned", "Reviewed PCN · planned", "#bd296c", outlook, false, true),
  group("CONFLICT", "Conflicting status", "#b23826", outlook, false, true),
  group("guide-pcn", "Guide connectors", connector, guide, true),
  group("guide-cycle", "Guide cycling paths", cycle, guide, true),
  group("guide-park", "Guide park paths", "#4d8e32", guide, true),
  group("guide-rail", "Guide Rail Corridor", "#a06522", guide, true),
  group("guide-island", "Guide Round Island Route", "#7952ad", guide, true),
  group("guide-east", "Eastern Corridor", "#176c8a", guide, true),
  group("closed", "Reported closures", "#ba352e", guide, true, true),
  group("diversion", "Temporary diversions", "#c36b0d", guide, true, true),
  group("future", "Future network", "#8d458b", guide, false, true),
  group("pending", "Pending designation", "#b7600d", guide, false, true),
  group("works", "Under construction", "#964b35", guide, false, true),
  group("mtb-easy", "Easy", "#638315", trails),
  group("mtb-medium", "Moderately difficult", "#006064", trails),
  group("mtb-hard", "Very difficult", "#2c3238", trails),
  group("mtb-expert", "Extremely difficult", "#626b76", trails, false, true),
];

export const initialGroups = keys.filter((g) => g.visible).map((g) => g.id);

type Metadata = {
  partial?: boolean;
  version: string;
  freshness: Publication["freshness"];
  sources: Record<string, Omit<LayerSource, "id">>;
  missing: string[];
  overview: boolean;
};

export function network(
  m: Metadata,
  features: Publication["data"]["features"],
): Publication {
  const sources: LayerSource[] = Object.entries(m.sources).map(
    ([id, item]) => ({
      ...item,
      id,
      ...(id === "osm"
        ? {
            download: {
              label: "Download road data",
              url: "/api/pcn?download=roads",
            },
          }
        : {}),
    }),
  );
  const active = sources.filter((s) => s.freshness !== "expired");
  const available = new Set(active.flatMap((s) => Object.keys(s.counts)));
  const groups = keys
    .filter((g) => available.has(g.id))
    .map((g) => ({
      ...g,
      zoomIn:
        m.overview && ["roads", "streets", "service", "park"].includes(g.id),
    }));
  const defaults = groups.filter((g) => g.visible).map((g) => g.id);
  const presets: NonNullable<Publication["presets"]>["options"] = [
    {
      label: "Everyday",
      ids: defaults,
      detail:
        "Connectors, park tracks and cycling paths. Loops and corridors are indicative. Check signs before riding.",
    },
    {
      label: "Connectors",
      ids: ["", "osm-pcn", "guide-pcn", "existing", "loop"],
      detail:
        "Park connectors, including OpenStreetMap (OSM), and indicative loops.",
    },
    {
      label: "Cycling",
      ids: ["lta", "osm-cycle", "guide-cycle", "EXISTING"],
      detail: "Cycling alignments from transport, planning and map sources.",
    },
    {
      label: "Corridors",
      ids: [
        "RIR",
        "RAIL CORRIDOR",
        "guide-east",
        "guide-island",
        "guide-rail",
        "loop",
      ],
      detail: "Indicative routes. Check access for each section.",
    },
    {
      label: "Plans",
      ids: [
        "PCN",
        "PLANNED",
        "planned",
        "CONFLICT",
        "future",
        "pending",
        "works",
      ],
      detail:
        "Future, indicative or conflicting lines. These do not grant access.",
    },
    {
      label: "Roads",
      ids: ["roads", "streets", "service"],
      detail:
        "Zoom in for streets. Road visibility does not indicate riding permission.",
    },
    {
      label: "Community",
      ids: groups
        .filter((g) => g.section === guide || g.section === trails)
        .map((g) => g.id),
      detail:
        "All guide lines, including future routes, closures and diversions. Planning reference only.",
    },
  ];
  const notices = [];
  if (m.missing.length)
    notices.push("Some sources unavailable (" + m.missing.join(", ") + ").");
  if (active.length < sources.length)
    notices.push("Expired sources are hidden.");
  if (active.some((s) => s.freshness === "stale"))
    notices.push("Some sources are overdue for a check.");
  return {
    version: m.version,
    partial: m.partial,
    data: { type: "FeatureCollection", features },
    groups,
    sources,
    freshness: m.freshness,
    notice: notices.join(" "),
    reference,
    presets: {
      label: "Show",
      options: presets.filter((p) => p.ids.some((id) => available.has(id))),
    },
  };
}

export function describeNetwork(props: Record<string, string | null>) {
  const kind = props.source ?? "";
  const name = props.name;
  if (kind === "lta")
    return {
      title: name ? name + " cycling path" : "Cycling path",
      detail:
        "LTA Cycling Path Network · Symbolic alignment. Current access unverified." +
        (props.pathType ? " Maintained by " + props.pathType + "." : ""),
    };
  if (kind === "osm-pcn")
    return {
      title: name || "OSM connector",
      detail: osmConnector + " Check access before riding.",
    };
  if (
    kind === "roads" ||
    kind === "streets" ||
    kind === "service" ||
    kind === "osm-cycle"
  )
    return {
      title: name || keys.find((k) => k.id === kind)!.label,
      detail:
        "OpenStreetMap · " +
        (props.pathType || "Mapped way") +
        ". For context only. Check access before riding.",
    };
  const key = keys.find((k) => k.id === kind);
  if (key && (key.section === guide || key.section === trails)) {
    const note =
      kind === "closed"
        ? "Reported closure. Check the latest diversion and official signs."
        : kind === "diversion"
          ? "Reported diversion. Check on-site signs."
          : ["future", "pending", "works"].includes(kind)
            ? "Do not assume this path is open."
            : "Check conditions and permitted use on site.";
    return {
      title: name || key.label,
      detail:
        "Community map · " +
        key.label +
        ". " +
        note +
        " This layer does not change routing.",
      evidence: reference,
    };
  }
  if (props.source === "existing" || props.source === "planned")
    return {
      title: props.name || "Park connector",
      detail:
        (props.source === "existing" ? "Existing" : "Planned") +
        " · " +
        props.note +
        " Access unverified. Checked " +
        props.checked,
      evidence: { label: "Project evidence", url: props.url || "" },
    };
  if (props.source === "CONFLICT")
    return {
      title: "Conflicting status",
      detail:
        "URA Master Plan 2025 · Both existing and planned for the same cycling line. Access unknown. Source IDs " +
        (Array.isArray(props.sourceIds)
          ? props.sourceIds.join(", ")
          : props.sourceIds),
    };
  if (
    key &&
    ["PCN", "RIR", "RAIL CORRIDOR", "EXISTING", "PLANNED"].includes(key.id)
  )
    return {
      title: key.label,
      detail:
        "URA Master Plan 2025 · " +
        (key.id === "PLANNED"
          ? "Planned alignment. Do not assume it is open."
          : key.id === "EXISTING"
            ? "Existing in the cycling plan. Current access unverified."
            : "Indicative alignment. Opening status and access unknown."),
    };
  if (props.source === "loop")
    return {
      title: props.name || "Park Connector Loop",
      detail:
        "Indicative NParks loop" +
        (props.pathType ? " · " + props.pathType : "") +
        " · Walking unknown · Cycling unknown",
    };
  const permission = (flag: unknown) =>
    flag === "Y" ? "allowed" : flag === "N" ? "prohibited" : "unknown";
  return {
    title: name || (kind === "park" ? "Park track" : "Unnamed connector"),
    detail:
      (props.pathType ? props.pathType + " · " : "") +
      "NParks reports · Walking " +
      permission(props.walking) +
      " · Cycling " +
      permission(props.cycling),
  };
}
