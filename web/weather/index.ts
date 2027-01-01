import type { DatasetPlugin } from "../shell";
import type { PointLayer, Point } from "../mapping/contract";

const time = new Intl.DateTimeFormat("en-SG", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Singapore", hour12: false,
});

const blue = "#0058ad";
export const weather: DatasetPlugin<PointLayer, unknown> = {
  id: "weather",
  version: "0.1.0",
  dataset: "rainfall",
  contribute: (read) => ({
    id: "weather",
    name: "Rainfall",
    buttonIcon: "cloud-rain",
    color: blue,
    hint: "Show a five-minute snapshot from NEA/MSS. Blue numbers show mm, grey shows zero and ? means no reading. Select a station for details. No automatic updates.",
    async snapshot(signal) {
      const response = await read(new URLSearchParams(), signal);
      if (!response.ok) throw Error();
      const { code, accessed, data } = await response.json();
      const [report] = data.readings;
      if (code !== 0 || data.readingUnit !== "mm" ||
          !data.readingType.includes("5 Minute Total") ||
          !Number.isFinite(accessed) || !Array.isArray(report.data)) throw Error();
      const amounts = new Map<string, number>();
      for (const { stationId, value } of report.data)
        if (typeof stationId === "string" && Number.isFinite(value) && value >= 0)
          amounts.set(stationId, value);
      const points = [];
      for (const { id, name, location } of data.stations) {
        const at: Point = [location?.longitude, location?.latitude];
        if (!at.every(Number.isFinite) || Math.abs(at[0]) > 180 || Math.abs(at[1]) > 90 ||
            typeof id !== "string" || typeof name !== "string") continue;
        const mm = amounts.get(id);
        points.push({
          at,
          label: name + " · " + (mm === undefined ? "No reading" : mm + " mm"),
          symbol: mm === undefined ? "?" : String(mm),
          color: mm === undefined ? "#754821" : mm ? blue : "#526173",
        });
      }
      if (!points.length) throw Error();
      return {
        points,
        summary: "Five-minute total · " + time.format(new Date(report.timestamp)) + " SGT",
        source: "NEA/MSS Rainfall",
        url: "https://data.gov.sg/datasets/d_6580738cdd7db79374ed3152159fbd69/view",
        licenceUrl: "https://data.gov.sg/open-data-licence",
        accessed: time.format(accessed) + " SGT",
      };
    },
  }),
};
