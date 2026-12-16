import { test, expect } from "bun:test";
import { tracking } from "./tracking";

test("ending a journey during location startup releases the late watch and ignores fixes", async () => {
  const pending = Promise.withResolvers<() => Promise<void>>();
  let removed = false;
  const fixes: unknown[] = [];
  let send!: (value: "lost") => void;
  const session = tracking(
    async (_, deliver) => {
      send = deliver;
      return pending.promise;
    },
    (value) => fixes.push(value),
  );
  const starting = session.active(true);
  await Promise.resolve();
  const ending = session.end();
  pending.resolve(async () => {
    removed = true;
  });
  await Promise.all([starting, ending]);
  send("lost");
  expect(removed).toBe(true);
  expect(fixes).toEqual([]);
});

test("leaving the app pauses foreground tracking unless background is opted in and revocable", async () => {
  const events: unknown[] = [];
  const session = tracking(
    async (background) => {
      events.push(background ? "background" : "foreground");
      return async () => {
        events.push("stop");
      };
    },
    (value) => events.push(value),
  );
  await session.active(true);
  await session.active(false);
  await session.active(true);
  await session.background(true);
  await session.active(false);
  await session.background(false);
  await session.end();
  expect(events).toEqual([
    "foreground",
    "stop",
    "lost",
    "foreground",
    "stop",
    "background",
    "stop",
    "lost",
  ]);
});

test("a denied permission shuts down the watch and blocks later events", async () => {
  const events: unknown[] = [];
  let send!: (value: "lost" | "denied") => void;
  const session = tracking(
    async (_, deliver) => {
      send = deliver;
      return async () => {
        events.push("removed");
      };
    },
    (value) => events.push(value),
  );
  await session.active(true);
  send("denied");
  send("lost");
  await session.active(true);
  expect(events).toEqual(["denied", "removed"]);
});

test("background registration failure is visible and resumes foreground tracking", async () => {
  const events: unknown[] = [];
  const session = tracking(
    async (background) => {
      if (background) throw Error();
      events.push("foreground");
      return async () => {
        events.push("removed");
      };
    },
    (value) => events.push(value),
    () => events.push("unavailable"),
  );
  await session.active(true);
  await session.background(true);
  await session.end();
  expect(events).toEqual([
    "foreground",
    "removed",
    "unavailable",
    "foreground",
    "removed",
  ]);
});
