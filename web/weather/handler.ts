import type { Handler } from "../handlers";

const url = "https://api-open.data.gov.sg/v2/real-time/api/rainfall";

async function read() {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (response.ok) {
      const body = await response.json();
      return Response.json({ ...body, accessed: Date.now() });
    }
  } catch {
    // A failed lookup also consumes this process's request allowance.
  }
  return new Response(null, { status: 503 });
}

let next = 0;
let result: Promise<Response> | undefined;
export const rainfall: Handler = {
  id: "rainfall",
  plugin: "weather",
  dataset: "rainfall",
  async get() {
    if (!result || Date.now() >= next) {
      next = Date.now() + 300000;
      result = read();
    }
    return (await result).clone();
  },
};
