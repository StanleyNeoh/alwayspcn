import { expect, test } from "bun:test";
import { routing } from "./index";

test("the route contribution rejects more than 32 saved waypoints", () => {
  let open!: (value: object) => void;
  routing.contribute(
    async () => new Response(),
    {
      register(kind, restore) {
        if (kind === "Route") open = restore;
      },
      save() {},
    },
    () => {},
    {},
  );
  const route = { mode: "walking", tolerance: "10", weights: {} };
  expect(() => open({ ...route, points: Array(35).fill([103, 1]) })).toThrow();
  expect(() =>
    open({ ...route, points: Array(34).fill([103, 1]) }),
  ).not.toThrow();
});

test("Singapore planning offers directions from any search result", () => {
  const previous = process.env.ALWAYSPCN_PUBLIC_AREA;
  try {
    process.env.ALWAYSPCN_PUBLIC_AREA = "singapore";
    const tool = routing.contribute(
      async () => new Response(),
      undefined!,
      () => {},
      {},
    );
    expect(tool.placeAction?.([103.711, 1.342])).toBe("Directions");
  } finally {
    if (previous === undefined) delete process.env.ALWAYSPCN_PUBLIC_AREA;
    else process.env.ALWAYSPCN_PUBLIC_AREA = previous;
  }
});
