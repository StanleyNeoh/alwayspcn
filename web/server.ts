import { availability, pluginSettings } from "./availability";
import { authPool, sessions } from "./sessions";
import { handlers } from "./handlers";
import { appDownloadUrl } from "./origin";
import { workspaceStore } from "./workspace-store";
import { workspaceAPI } from "./workspace-api";
const store = authPool ? await workspaceStore(authPool) : undefined;
const workspace = workspaceAPI(sessions, store, availability.flags);
const build = await Bun.build({
  entrypoints: ["guest.ts", ...new Bun.Glob("*/*.worker.ts").scanSync(".")],
  naming: "[name].[ext]",
  define: {
    "process.env.APCN_IOS_APP_URL": JSON.stringify(
      appDownloadUrl(process.env.APCN_IOS_APP_URL),
    ),
    "process.env.APCN_ANDROID_APP_URL": JSON.stringify(
      appDownloadUrl(process.env.APCN_ANDROID_APP_URL),
    ),
  },
  minify: true,
});
if (!build.success) throw new AggregateError(build.logs);
const files = new Map<string, Blob>();
let html = await Bun.file("index.html").text();
for (const file of build.outputs) {
  const url = file.path.slice(1);
  files.set(url, file);
  html = html.replaceAll(`"${url}"`, `"${url}?v=${file.hash}"`);
}
files.set("/", new Blob([html], { type: "text/html;charset=utf-8" }));

const server = Bun.serve({
  hostname: process.env.APCN_HOST ?? "127.0.0.1",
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
    if (url.pathname === "/api/workspace") return workspace(request);
    if (url.pathname === "/api/plugins") {
      if (request.method === "GET" && server.upgrade(request)) return;
      return pluginSettings(request, (data) =>
        server.publish("availability", data),
      );
    }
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
