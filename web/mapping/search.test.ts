import { expect, test } from "bun:test";
import { coordinatesPlace, decodePlaces, placeSearch } from "./search";

test("paste Singapore latitude first and never reinterpret invalid or swapped coordinates", () => {
  expect(coordinatesPlace("1.3521, 103.8198")?.center).toEqual([
    103.8198, 1.3521,
  ]);
  for (const query of [
    "",
    "103.8,1.3",
    "1.3, 202",
    "838998",
    "1.,",
    "1.3, 103.8, 1",
  ])
    expect(coordinatesPlace(query)).toBeUndefined();
});

test("rank names, disambiguate station names and deduplicate local matches", () => {
  const places = decodePlaces([
    ["Kallang", "Station", 103.873, 1.31],
    ["Kallang Road", "Road", 103.87, 1.31],
    ["East Coast Park", "Park", 103.9126, 1.3008],
  ]);
  const localSearch = placeSearch(places);
  expect(localSearch("kallang mrt")[0].name).toBe("Kallang");
  expect(localSearch("KALLANG")[0].detail).toBe("Station");
  expect(
    localSearch("east coast park").filter((p) => p.name === "East Coast Park"),
  ).toHaveLength(1);
  expect(localSearch("bishan ang mo kio")[0].name).toContain("Bishan");
  expect(localSearch("1.305,103.88")[0].source).toBe("Coordinates");
  expect(() => decodePlaces([["Test", "Park", 1, 103]])).toThrow();
});
