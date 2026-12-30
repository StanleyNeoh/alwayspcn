import { decodePlaces } from "../mapping/search";
import { network, describeNetwork, initialGroups } from "./layers";
import type { LinePlugin } from "../mapping/contract";
import type { DatasetPlugin } from "../shell";

export const pcn: DatasetPlugin<LinePlugin, unknown> = {
  id: "pcn-overlay",
  version: "0.1.0",
  dataset: "pcn",
  contribute(read) {
    return {
      id: "pcn",
      name: "Park connectors",
      initialGroups,
      color: "#00966c",
      async load([w, s, e, n], signal, visible) {
        const bounds = [
          Math.max(w, 103.5),
          Math.max(s, 1.1),
          Math.min(e, 104.15),
          Math.min(n, 1.55),
        ];
        if (bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) return null;
        const query = new URLSearchParams({
          bbox: bounds.join(","),
          compress: "gzip",
        });
        if (visible) query.set("groups", JSON.stringify(visible));
        const response = await read(query, signal);
        if (!response.ok) throw Error();
        const { metadata: m, features } = await response.json();
        if (
          m?.schema !== "pcn.v1" ||
          !m.sources ||
          typeof m.sources !== "object" ||
          Array.isArray(m.sources) ||
          !Object.keys(m.sources).length ||
          !Array.isArray(m.missing) ||
          !Array.isArray(features) ||
          !["fresh", "stale", "expired"].includes(m.freshness)
        )
          throw Error("Invalid layer metadata");
        for (const feature of features) {
          const props = feature.properties;
          const review = props.review;
          if (!review) continue;
          feature.properties = {
            ...props,
            source: review.status,
            name: review.title,
            note: review.note,
            checked: review.checked,
            url: review.url,
          };
        }
        const pub = network(m, features);
        if (
          pub.sources.some((s) => s.id === "osm" && s.freshness !== "expired")
        )
          pub.places = async (signal) => {
            const res = await read(
              new URLSearchParams({ catalog: "places" }),
              signal,
            );
            if (!res.ok) throw Error("Place list unavailable");
            return decodePlaces(await res.json());
          };
        return pub;
      },
      describe: describeNetwork,
    };
  },
};
