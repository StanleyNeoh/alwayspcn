import { expect, test } from "bun:test";
import { coordinatesPlace, decodePlaces, placeSearch } from "./search";
import { placeDetail, suggestionDetail } from "./landmarks";
import { searchCatalogues } from "./catalogues";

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

test("Singapore postal codes keep leading zeroes and street numbers stay distinct", () => {
  const search = placeSearch(
    decodePlaces([
      [
        "Example Plaza",
        "Mall",
        103.84,
        1.3,
        "018956",
        "10 Bayfront Avenue",
        "EXP",
      ],
      ["Example Cafe", "Cafe", 103.841, 1.301, "018956", "10 Bayfront Avenue"],
      ["123 Ang Mo Kio Avenue 6", "Address", 103.845, 1.37, "560123"],
      ["123 Ang Mo Kio Avenue 61", "Address", 103.846, 1.371, "560124"],
    ]),
  );
  for (const text of [
    "018956",
    "018 956",
    "S018956",
    "S(018956)",
    "Singapore 018956",
    "SG 018956",
    "10 Bayfront Ave, Singapore 018956",
  ]) {
    const first = search(text)[0];
    expect(first.name).toBe("Example Plaza");
    expect(first.center).toEqual([103.84, 1.3]);
    expect(placeDetail(first)).toContain("10 Bayfront Avenue · 018956");
  }
  expect(search("01895")[0].postcode).toBe("018956");
  expect(search("018955")).toEqual([]);
  expect(search("1 Bayfront Ave")).toEqual([]);
  expect(search("blk 123 amk ave 6").map((p) => p.postcode)).toEqual([
    "560123",
  ]);
  expect(search("Ang Mo Kio Avenue 6 Block 123")[0].postcode).toBe("560123");
  expect(search("560123")[0].name).toBe("123 Ang Mo Kio Avenue 6");
  expect(search("EXP")[0].name).toBe("Example Plaza");
});

test("find landmarks, branches and stations by alias, district, category and station code", () => {
  const search = placeSearch(
    decodePlaces([
      [
        "VivoCity",
        "Mall",
        103.82,
        1.26,
        "098585",
        "1 HarbourFront Walk",
        "怡丰城",
      ],
      [
        "One Market",
        "Supermarket",
        103.81,
        1.31,
        "111111",
        "1 Example Road, Queenstown",
      ],
      [
        "One Market",
        "Supermarket",
        103.82,
        1.32,
        "222222",
        "2 Example Road, Bishan",
      ],
      ["Bishan", "Station", 103.85, 1.35, "", "", "NS17;CC15"],
      ["Bishan", "District", 103.84, 1.35],
      ["Changi Airport Terminal 3", "Airport terminal", 103.98, 1.36],
    ]),
  );
  expect(search("Vivo City")[0].name).toBe("VivoCity");
  expect(search("怡丰城")[0].name).toBe("VivoCity");
  expect(search("one market")).toHaveLength(2);
  expect(search("One Market Bishan")[0].postcode).toBe("222222");
  expect(search("supermarket queenstown")[0].postcode).toBe("111111");
  expect(search("2 example rd")[0].postcode).toBe("222222");
  expect(search("NS17")[0].name).toBe("Bishan");
  expect(search("bishan MRT")[0].detail).toBe("Station");
  expect(search("changi t3")[0].name).toBe("Changi Airport Terminal 3");
  expect(search("East Coast Park")[0].name).toBe("East Coast Park");
});

test("reject malformed postal codes, addresses and aliases in a catalogue", () => {
  for (const fields of [
    [18956],
    ["12345"],
    ["12345A"],
    ["000000"],
    ["123456", 50],
    ["", "", {}],
  ]) {
    expect(() =>
      decodePlaces([["Example", "Mall", 103.84, 1.3, ...fields]]),
    ).toThrow();
  }
});

test("prefer the destination to tenants, similarly named bus stops and nearby artwork", () => {
  const search = placeSearch(
    decodePlaces([
      ["#NUS", "Artwork", 103.84, 1.31],
      ["Khoo Teck Puat Hospital", "Hospital", 103.83, 1.42],
      ["Bishan", "Station", 103.85, 1.35],
      [
        "National University of Singapore",
        "University",
        103.77,
        1.29,
        "119077",
        "",
        "NUS",
      ],
      ["Tampines Hub Running Track", "Track", 103.94, 1.35],
      ["Our Tampines Hub", "Sports centre", 103.94, 1.35],
      ["Punggol Station/Waterway Point", "Bus stop", 103.9, 1.41],
      [
        "Waterway Point",
        "Mall",
        103.902,
        1.406,
        "828763",
        "83 Punggol Central",
      ],
      ["Changi Airport Terminal 3", "Airport terminal", 103.98, 1.36],
      ["Terminal 3", "Building", 103.98, 1.36, "", "Changi"],
    ]),
  );
  expect(search("NUS", [103.84, 1.31])[0].detail).toBe("University");
  expect(search("ktph")[0].name).toBe("Khoo Teck Puat Hospital");
  expect(search("hospitals")[0].detail).toBe("Hospital");
  expect(search("MRT station")[0].name).toBe("Bishan");
  expect(search("airport")[0].detail).toBe("Airport terminal");
  expect(search("tampines hub")[0].name).toBe("Our Tampines Hub");
  expect(search("punggol waterway point")[0].detail).toBe("Mall");
  expect(search("changi t3")[0].detail).toBe("Airport terminal");
});

test("use the current map view to order identical branches and distinguish their pins", () => {
  const search = placeSearch(
    decodePlaces([
      ["Tea", "Cafe", 103.83, 1.33, "", "Bishan"],
      ["Tea", "Cafe", 103.84, 1.34, "", "Bishan"],
    ]),
  );
  const first = search("tea", [103.841, 1.34]);
  expect(first).toHaveLength(2);
  expect(suggestionDetail(first[0], first)).toContain("1.34, 103.84");
  expect(search("cafe", [103.831, 1.33])[0].center).toEqual([103.83, 1.33]);
});

test("refresh an open search and discard indexes from removed sources", async () => {
  const { search, update } = searchCatalogues(() => [103.84, 1.31]);
  const results: string[] = [];
  const stop = search.onChange!(() => {
    if (!search.loading) results.push(search("012345")[0]?.name ?? "");
  });
  update("addresses", "loading");
  expect(search.loading).toBe(true);
  const old = decodePlaces([["Old Town", "Mall", 103.86, 1.35, "012345"]]);
  update("addresses", old);
  update(
    "addresses",
    decodePlaces([["New Town", "Mall", 103.85, 1.34, "012345"]]),
  );
  await Promise.resolve();
  expect(results).toEqual(["New Town"]);
  update("addresses");
  expect(results).toEqual(["New Town", ""]);
  expect(search("012345")).toEqual([]);
  expect(search("east coast park")[0].name).toBe("East Coast Park");
  stop();
  update("other");
  expect(results).toHaveLength(2);
});
