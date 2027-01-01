import { expect, test } from "bun:test";
import { legendEntries } from "./legend";

test("legend groups like strokes, keeps dashed meanings separate and omits zoomed-out details", () => {
  const style = { color: "#00845e", visible: true };
  const entries = legendEntries([
    { ...style, id: "a", label: "Paths" },
    { ...style, id: "b", label: "Plans", dashed: true },
    { ...style, id: "c", label: "Local paths", dashed: false },
    { ...style, id: "d", label: "Tracks", zoomIn: true },
  ]);
  expect(entries).toEqual([
    { color: style.color, labels: ["Paths", "Local paths"], dashed: false },
    { color: style.color, labels: ["Plans"], dashed: true },
  ]);
});
