import type { createSessions } from "./auth";
import type { accountDocuments } from "./documents";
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
  documents: Awaited<ReturnType<typeof accountDocuments>> | undefined,
  flags: Flags,
) {
  return (request: Request) =>
    sessions.protect(request, "account", async (user) => {
      if (!documents) return new Response(null, { status: 503 });
      const expected = request.headers.get("X-Account");
      if (expected !== null && expected !== user.id)
        return new Response(null, { status: 403 });
      if (request.method === "GET") {
        let choices = await documents.read(user.id, "workspace");
        if (!choices) {
          const initial = defaults(
            catalog,
            library(catalog, resources, flags, false).guest,
          );
          await documents.write(user.id, "workspace", initial, true);
          choices = await documents.read(user.id, "workspace");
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
        !ids(enabled) ||
        !ids(pins) ||
        !record(preferences) ||
        !Object.values(preferences).every(record)
      )
        return new Response(null, { status: 400 });
      await documents.write(user.id, "workspace", {
        enabled,
        pins,
        preferences,
      });
      return new Response(null, { status: 204 });
    });
}
