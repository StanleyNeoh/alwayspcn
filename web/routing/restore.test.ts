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
