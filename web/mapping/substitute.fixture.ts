import { catalog } from "../catalog";
import { mapping } from "./index";
import { openWorkspace } from "../shell";
import type { MapTool } from "./contract";

const app = openWorkspace(
  document.querySelector("main")!,
  [mapping],
  "mapping",
  [
    {
      id: "broken",
      version: "1",
      dataset: "example",
      contribute(): MapTool {
        return {
          id: "broken",
          name: "Broken planner",
          placeAction() {
            throw Error("Unavailable");
          },
          open: () => () => {},
        };
      },
    },
    {
      id: "alternative",
      version: "1",
      dataset: "example",
      contribute(): MapTool {
        return {
          id: "alternative",
          name: "Other planner",
          placeAction: () => "Directions",
          open(content, sketch, point) {
            content.textContent = point?.join(", ") ?? "No destination";
            if (point) sketch.draw([point]);
            return () => sketch.draw([]);
          },
        };
      },
    },
  ],
  [
    ...catalog,
    ...["broken", "alternative"].map((id) => ({
      ...catalog[1],
      id,
      version: "1",
      datasets: ["example"],
    })),
  ],
);
app.update(["broken"]);
Object.assign(window, { app });
