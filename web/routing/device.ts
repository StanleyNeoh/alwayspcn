import type { Calculation } from "./execution";
import type { Read } from "./load";
import type { Request } from "./solve";

let idle: Worker | undefined;
let release: ReturnType<typeof setTimeout> | undefined;

export function onDevice(
  read: Read,
  input: Request,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  signal.throwIfAborted();
  clearTimeout(release);
  const worker =
    idle ??
    new Worker(new URL("./plan.worker.js", document.baseURI), {
      type: "module",
    });
  idle = undefined;
  return new Promise<Calculation>((resolve, reject) => {
    let finished = false;
    function finish(error?: unknown, result?: Calculation) {
      if (finished) return;
      finished = true;
      signal.removeEventListener("abort", cancel);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (result) {
        idle?.terminate();
        idle = worker;
        clearTimeout(release);
        release = setTimeout(() => {
          idle?.terminate();
          idle = undefined;
        }, 120000);
        resolve(result);
      } else {
        worker.terminate();
        reject(error);
      }
    }
    function cancel() {
      finish(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessageerror = worker.onerror = () =>
      finish(Error("Device calculation failed. Reload and try again."));
    worker.onmessage = async ({ data }) => {
      if (finished) return;
      if (data.kind === "progress") progress(data.message);
      else if (data.kind === "result") finish(undefined, data.result);
      else if (data.kind === "error") finish(Error(data.message));
      else if (data.kind === "read") {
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
    worker.postMessage({ kind: "plan", input });
  });
}
