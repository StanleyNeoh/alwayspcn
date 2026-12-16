const build = await Bun.build({
  entrypoints: ["guest.ts", ...new Bun.Glob("*/*.worker.ts").scanSync(".")],
  naming: "[name].[ext]",
  minify: true,
});
if (!build.success) throw new AggregateError(build.logs);
const files = new Map<string, Blob>([["/", Bun.file("index.html")]]);
for (const file of build.outputs) files.set(file.path.slice(1), file);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 3000),
  fetch(request) {
    const file = files.get(new URL(request.url).pathname);
    return file
      ? new Response(file)
      : new Response("Not found", { status: 404 });
  },
});
console.log(server.url.href);
