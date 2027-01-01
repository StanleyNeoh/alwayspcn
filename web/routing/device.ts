import type { Calculation } from "./execution";
import type { Read } from "./load";
import type { Request } from "./solve";
import type { LocalStreets } from "../mapping/contract";
import type { Route } from "./guidance";

let idle: Worker | undefined;
let release: ReturnType<typeof setTimeout> | undefined;

export type DeviceJob =
  | { kind: "plan"; input: Request }
  | { kind: "prepare"; version: string }
  | { kind: "streets"; bounds: Parameters<LocalStreets>[0]; zoom: number }
  | { kind: "reroute"; input: Request };

function takeWorker() {
  clearTimeout(release);
  const worker =
    idle ??
    new Worker(new URL("/plan.worker.js", document.baseURI), {
      type: "module",
    });
  idle = undefined;
  return worker;
}

export async function onDevice(
  read: Read,
  input: Request,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  signal.throwIfAborted();
  const worker = takeWorker();
  try {
    const result = await send<Calculation>(
      worker,
      read,
      { kind: "plan", input },
      signal,
      progress,
    );
    idle?.terminate();
    idle = worker;
    clearTimeout(release);
    release = setTimeout(() => {
      idle?.terminate();
      idle = undefined;
    }, 120000);
    return result;
  } catch (error) {
    worker.terminate();
    throw error;
  }
}

/** Reserve one worker for a trip. Only preparation can fetch public data.
 * Map movement and reroutes have no access to the network reader. */
export function navigationDevice(
  read: Read,
  version: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const worker = takeWorker();
  signal.addEventListener("abort", () => worker.terminate(), { once: true });
  const ready = send<string>(
    worker,
    read,
    { kind: "prepare", version },
    signal,
  );
  let queue = Promise.resolve();
  function local<T>(job: DeviceJob) {
    const task = queue.then(async () => {
      await ready;
      return send<T>(worker, undefined, job, signal);
    });
    queue = task.then(
      () => {},
      () => {},
    );
    return task;
  }
  const streets: LocalStreets = (bounds, zoom) =>
    local<Awaited<ReturnType<LocalStreets>>>({ kind: "streets", bounds, zoom });
  return {
    ready,
    streets,
    reroute: (input: Request) => local<Route>({ kind: "reroute", input }),
  };
}

function send<T>(
  worker: Worker,
  read: Read | undefined,
  job: DeviceJob,
  signal: AbortSignal,
  progress?: (message: string) => void,
) {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    let finished = false;
    function finish(error?: unknown, result?: T) {
      if (finished) return;
      finished = true;
      signal.removeEventListener("abort", cancel);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (result !== undefined) resolve(result);
      else reject(error);
    }
    function cancel() {
      finish(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessageerror = worker.onerror = () =>
      finish(Error("Device calculation failed. Reload and try again."));
    worker.onmessage = async ({ data }) => {
      if (finished) return;
      if (data.kind === "progress") progress?.(data.message);
      else if (data.kind === "result") finish(undefined, data.result);
      else if (data.kind === "error") finish(Error(data.message));
      else if (data.kind === "read") {
        if (!read)
          return finish(Error("No network access during live guidance."));
        try {
          const response = await read(new URLSearchParams(data.query), signal);
          if (!response.ok || response.status === 204) {
            worker.postMessage({ kind: "graph", status: response.status });
            return;
          }
          const bytes = await response.arrayBuffer();
          if (!finished)
            worker.postMessage(
              { kind: "graph", bytes, status: response.status },
              [bytes],
            );
        } catch (error) {
          if (finished) return;
          if (error instanceof TypeError)
            worker.postMessage({ kind: "graph", status: 0 });
          else finish(error);
        }
      }
    };
    worker.postMessage(job);
  });
}
