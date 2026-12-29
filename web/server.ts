import "./defaults";
import { availability, pluginSettings } from "./availability";
import { admin } from "./admin";
import { authPool, sessions } from "./sessions";
import { handlers } from "./handlers";
import { accountDocuments } from "./documents";
import { workspaceAPI } from "./workspace-api";
import { savedAPI } from "./saved-api";
const documents = authPool ? await accountDocuments(authPool) : undefined;
const saved = savedAPI(sessions, documents, availability.flags);
const workspace = workspaceAPI(sessions, documents, availability.flags);
const build = await Bun.build({
  entrypoints: ["guest.ts", ...new Bun.Glob("*/*.worker.ts").scanSync(".")],
  naming: "[name].[ext]",
  minify: true,
  define: {
    "process.env.ALWAYSPCN_PUBLIC_GRAPH": JSON.stringify(
      process.env.ALWAYSPCN_PUBLIC_GRAPH ?? "",
    ),
    "process.env.ALWAYSPCN_PUBLIC_AREA": JSON.stringify(
      process.env.ALWAYSPCN_PUBLIC_AREA ?? "",
    ),
  },
});
if (!build.success) throw new AggregateError(build.logs);
const files = new Map<string, Blob>();
let html = await Bun.file("index.html").text();
for (const file of build.outputs) {
  files.set(file.path.slice(1), file);
  // Keep relative URLs under the proxy prefix and bypass stale app bundles.
  html = html.replaceAll(`"${file.path}"`, `"${file.path}?v=${file.hash}"`);
}
files.set("/", new Blob([html], { type: "text/html;charset=utf-8" }));

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 3000),
  websocket: {
    open(socket) {
      socket.subscribe("availability");
      socket.send(JSON.stringify(availability.flags));
    },
    message(socket) {
      socket.close();
    },
  },
  async fetch(request, server) {
    const url = new URL(request.url);
    if (url.pathname === "/api/saved") return saved(request);
    if (url.pathname === "/api/workspace") return workspace(request);
    if (url.pathname === "/api/plugins") {
      if (request.method === "GET" && server.upgrade(request)) return;
      return pluginSettings(request, (data) =>
        server.publish("availability", data),
      );
    }
    if (url.pathname === "/admin" || url.pathname.startsWith("/api/admin/"))
      return admin(request, sessions);
    if (
      url.pathname === "/api/session" ||
      url.pathname.startsWith("/api/auth/")
    )
      return sessions.handle(request);
    if (url.pathname === "/auth-return")
      return new Response(
        "<!doctype html><title>AlwaysPCN</title>Return to your map.<script>window.close()</script>",
        {
          headers: { "Content-Type": "text/html", "Cache-Control": "no-store" },
        },
      );
    if (url.pathname === "/account" || url.pathname === "/api/account")
      return sessions.protect(request, "account", (user) =>
        Response.json(user),
      );
    const handler = handlers.find((h) => url.pathname === "/api/" + h.id);
    if (handler) {
      const serve =
        request.method === "GET"
          ? () => handler.get(url.searchParams)
          : request.method === "POST" && handler.post
            ? () => handler.post!(request)
            : undefined;
      if (!serve) return new Response(null, { status: 405 });
      return availability.serve(
        !!(await sessions.account(request)),
        handler.plugin,
        handler.dataset,
        serve,
      );
    }
    const file = files.get(url.pathname);
    return file
      ? new Response(file, { headers: { "Cache-Control": "no-store" } })
      : new Response("Not found", { status: 404 });
  },
});
console.log(server.url.href);
