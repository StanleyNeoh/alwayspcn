import { expect, test } from "bun:test";
import { spawn } from "bun";
async function withServer(check: (base: string) => Promise<void>) {
  const server = spawn(["bun", "server.ts"], {
    env: { ...process.env, PORT: "0" },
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
test.skipIf(!process.env.PCN_DATABASE_URL)(
  "published viewport includes the Kallang connector",
  () =>
    withServer(async (base) => {
      const response = await fetch(
        base + "api/pcn?bbox=103.867,1.321,103.868,1.322",
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        metadata: { schema: "pcn.v1" },
        features: expect.arrayContaining([
          expect.objectContaining({ id: 15043 }),
        ]),
      });
    }),
);
