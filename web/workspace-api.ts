import type { createSessions } from "./auth";
import type { workspaceStore } from "./workspace-store";
import { library, type Flags } from "./plugins";
import { catalog, resources } from "./catalog";
import { defaults } from "./workspace";

function ids(value: unknown) {
  return (
    Array.isArray(value) &&
    value.every((id) => typeof id === "string" && /^[\w.-]{1,80}$/.test(id)) &&
    new Set(value).size === value.length
  );
}
function record(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value);
}
export function workspaceAPI(
  sessions: Awaited<ReturnType<typeof createSessions>>,
  store: Awaited<ReturnType<typeof workspaceStore>> | undefined,
  flags: Flags,
) {
  return (request: Request) =>
    sessions.protect(request, "account", async (user) => {
      if (!store) return new Response(null, { status: 503 });
      const expected = request.headers.get("X-Account");
      if (expected !== user.id) return new Response(null, { status: 403 });
      if (request.method === "GET") {
        let choices = await store.read(user.id);
        if (!choices) {
          const initial = defaults(
            catalog,
            library(catalog, resources, flags, false).guest,
          );
          await store.write(user.id, initial, true);
          choices = await store.read(user.id);
        }
        return Response.json(choices);
      }
      if (request.method !== "PUT") return new Response(null, { status: 405 });
      const text = await request.text();
      if (text.length > 65536) return new Response(null, { status: 413 });
      let input;
      try {
        input = JSON.parse(text);
      } catch {
        return new Response(null, { status: 400 });
      }
      const { enabled, pins, preferences } = input ?? {};
      if (
        Object.keys(input ?? {}).length !== 3 ||
        !ids(enabled) ||
        !ids(pins) ||
        !record(preferences) ||
        !Object.values(preferences).every(record)
      )
        return new Response(null, { status: 400 });
      await store.write(user.id, {
        enabled,
        pins,
        preferences,
      });
      return new Response(null, { status: 204 });
    });
}
