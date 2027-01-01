import { expect, test } from "bun:test";
import type { Point } from "../mapping/contract";
import { coverage } from "./coverage";

test("adjacent segments stay continuous and dismounts span a change in PCN status", () => {
  const geometry: Point[] = Array.from({ length: 7 }, (_, i) => [103, i]);
  const route = {
    geometry,
    metres: 60,
    segments: [
      { metres: 10, attributes: { pcn: true, dismount: true } },
      { metres: 10, attributes: { pcn: true, dismount: true } },
      { metres: 10, attributes: { pcn: null, dismount: true } },
      { metres: 10, attributes: { pcn: null, dismount: false } },
      { metres: 10, attributes: { pcn: true, dismount: true } },
      { metres: 10, attributes: { pcn: true, dismount: false } },
    ],
  };
  const { strokes, description } = coverage(route, true);
  expect(description).toBe("67% PCN · 20 m unknown");
  expect(strokes).toHaveLength(3);
  const [other, connectors, dismount] = strokes;
  expect(other.lines).toEqual([geometry.slice(2, 5)]);
  expect(connectors.lines).toEqual([geometry.slice(0, 3), geometry.slice(4)]);
  expect(dismount.dashed).toBeTrue();
  expect(dismount.label).toBe("Walk your bike · 40 m total");
  expect(dismount.lines).toEqual([geometry.slice(0, 4), geometry.slice(4, 6)]);
  expect(coverage(route).strokes).toEqual([other, connectors]);
});
