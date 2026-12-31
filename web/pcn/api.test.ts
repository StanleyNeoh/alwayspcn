import { expect, test } from "bun:test";
import { spawn } from "bun";
async function withServer(
  check: (base: string) => Promise<void>,
  hostname?: string,
) {
  const server = spawn(["bun", "server.ts"], {
    env: { ...process.env, APCN_HOST: hostname, PORT: "0" },
    stdout: "pipe",
  });
  try {
    const { value } = await server.stdout.getReader().read();
    const base = new TextDecoder().decode(value).trim();
    await check(base);
  } finally {
    server.kill();
  }
}
test("the server defaults to loopback and honors APCN_HOST", async () => {
  for (const host of [undefined, "localhost"]) {
    await withServer(async (base) => {
      expect(new URL(base).hostname).toBe(host ?? "127.0.0.1");
      expect((await fetch(base + "api/session")).status).toBe(200);
    }, host);
  }
});
test("refuses invalid or unbounded requests", () =>
  withServer(async (base) => {
    for (const query of [
      "?bbox=103,1,105,2",
      "",
      "?bbox=103,1,104,",
      "?bbox=104,1,103,2",
      "?bbox=103,1,103.1,NaN",
      "?bbox=0,0,0.1,0.1",
    ])
      expect((await fetch(base + "api/pcn" + query)).status).toBe(400);
  }));
test("serve the app, assets and API only at the origin root", () =>
  withServer(async (base) => {
    const html = await (await fetch(base)).text();
    for (const file of ["guest.css", "guest.js"]) {
      expect(html).toContain('"/' + file + "?v=");
      expect((await fetch(base + file)).status).toBe(200);
    }
    for (const path of ["tiles.worker.js", "plan.worker.js", "api/session"]) {
      expect((await fetch(base + path)).status).toBe(200);
    }
    for (const path of [
      "app/",
      "app/api/session",
      "api/unknown",
      "data/singapore/current.json",
      ".temp/network/refresh-status.json",
    ]) {
      expect((await fetch(base + path)).status).toBe(404);
    }
    for (const query of [
      "groups=invalid",
      "groups={}",
      "groups=[1]",
      "bbox=103.8,1.3,103.9,1.4",
    ]) {
      expect(
        (await fetch(base + "api/pcn?bbox=103.8,1.3,103.9,1.4&" + query))
          .status,
      ).toBe(400);
    }
  }));
