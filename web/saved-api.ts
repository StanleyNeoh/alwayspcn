import type { createSessions } from "./auth";
import type { accountDocuments } from "./documents";
import { library, type Flags } from "./plugins";
import { catalog, resources } from "./catalog";
import type { Choices } from "./workspace";
import type { SavedItem } from "./saved";

export function savedAPI(
  sessions: Awaited<ReturnType<typeof createSessions>>,
  documents: Awaited<ReturnType<typeof accountDocuments>> | undefined,
  flags: Flags,
) {
  return (request: Request) =>
    sessions.protect(request, "account", async (user) => {
      if (!documents) return new Response(null, { status: 503 });
      const expected = request.headers.get("X-Account");
      const denied = () => new Response(null, { status: 403 });
      if (expected !== null && expected !== user.id) return denied();
      const choices = (await documents.read(user.id, "workspace")) as
        Choices | undefined;
      const active = () =>
        library(catalog, resources, flags, true)
          .active([
            ...catalog.filter((p) => p.workspace).map((p) => p.id),
            ...(choices?.enabled ?? []),
          ])
          .filter((id) =>
            catalog.some((p) => p.id === id && p.permissions.includes("saved")),
          );
      if (request.method === "GET") {
        const items = await documents.listSaved(user.id);
        const allowed = active();
        return Response.json(
          items.filter((item) => allowed.includes(item.plugin)),
        );
      }
      if (request.method !== "PUT") return new Response(null, { status: 405 });
      const text = await request.text();
      if (text.length > 65536) return new Response(null, { status: 413 });
      let item: SavedItem;
      try {
        item = JSON.parse(text);
      } catch {
        return new Response(null, { status: 400 });
      }
      const label = (v: unknown) =>
        typeof v === "string" && v.trim() && v.length <= 120;
      if (
        !item ||
        typeof item.id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(item.id) ||
        !label(item.name) ||
        !label(item.kind) ||
        !item.value ||
        typeof item.value !== "object" ||
        Array.isArray(item.value)
      )
        return new Response(null, { status: 400 });
      if (!active().includes(item.plugin)) return denied();
      await documents.write(
        user.id,
        "saved:" + item.plugin + ":" + item.id,
        item,
      );
      return new Response(null, { status: 204 });
    });
}
