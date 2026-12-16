import type { Fix } from "../web/routing/progress";

export type Observation = Fix | "lost" | "denied";
type Stop = () => Promise<void>;
export type Watch = (
  background: boolean,
  deliver: (value: Observation) => void,
) => Promise<Stop>;

// Serialize native registration and removal. Invalidate callbacks immediately,
// even when a permission sheet or OS registration is still outstanding.
export function tracking(
  watch: Watch,
  deliver: (value: Observation) => void,
  unavailable: () => void = () => {},
) {
  let queue = Promise.resolve();
  let stop: Stop | undefined;
  let ended = false,
    foreground = false,
    background = false;
  let revision = 0;
  function change() {
    const token = ++revision;
    queue = queue
      .then(async () => {
        if (stop) await stop();
        stop = undefined;
        if (token !== revision || ended) return;
        if (!foreground && !background) return deliver("lost");
        const accept = (value: Observation) => {
          if (token !== revision) return;
          deliver(value);
          if (value === "denied") {
            ended = true;
            void change();
          }
        };
        try {
          stop = await watch(background, accept);
        } catch (error) {
          if (!background || token !== revision) throw error;
          background = false;
          unavailable();
          if (foreground) stop = await watch(false, accept);
          else deliver("lost");
        }
      })
      .catch(() => {
        if (token === revision && !ended) deliver("lost");
      });
    return queue;
  }
  return {
    active(value: boolean) {
      foreground = value;
      return background ? queue : change();
    },
    background(value: boolean) {
      background = value;
      return change();
    },
    end() {
      ended = true;
      return change();
    },
  };
}
