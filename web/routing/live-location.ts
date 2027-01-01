import type { Point } from "../mapping/contract";
import type { BrowserServices } from "../shell";

export type NavigationServices = BrowserServices & { location: Geolocation };

export type Fix = {
  point: Point;
  accuracy: number;
  heading: number | null;
  time: number;
};

const maxAge = 30000;

/** A watch belongs to one visible session. Late callbacks from a closed
 * permission prompt or a previous foreground interval must be harmless. */
export function watchLocation(
  { location, wakeLock }: NavigationServices,
  signal: AbortSignal,
  position: (fix: Fix) => void,
  waiting: (title: string, detail: string) => void,
  denied: () => void,
) {
  let generation = 0;
  let watch: number | undefined;
  let stale: ReturnType<typeof setTimeout> | undefined;
  let lock: WakeLockSentinel | undefined;
  function pause() {
    generation++;
    clearTimeout(stale);
    if (watch !== undefined) location.clearWatch(watch);
    watch = undefined;
    void lock?.release().catch(() => {});
    lock = undefined;
  }
  async function keepAwake(id: number) {
    try {
      const acquired = await wakeLock?.();
      if (id === generation) lock = acquired;
      else await acquired?.release();
    } catch {
      // Screen wake locks are optional and may be denied on low battery.
    }
  }
  function resume() {
    pause();
    if (signal.aborted) return;
    if (document.hidden) {
      waiting("Navigation paused", "Return to this tab to resume.");
      return;
    }
    const id = generation;
    let last = 0;
    waiting(
      "Finding your location…",
      "Allow location and keep this tab visible.",
    );
    function lost() {
      if (id !== generation) return;
      clearTimeout(stale);
      waiting(
        "Waiting for location",
        "Check your location settings or move into the open.",
      );
    }
    function update({ coords, timestamp }: GeolocationPosition) {
      if (id !== generation || timestamp < last) return;
      const { longitude, latitude, accuracy, heading, speed } = coords;
      const age = Date.now() - timestamp;
      if (
        ![longitude, latitude, accuracy, age].every(Number.isFinite) ||
        accuracy < 0 ||
        age >= maxAge ||
        age < -5000
      )
        return lost();
      last = timestamp;
      clearTimeout(stale);
      stale = setTimeout(lost, maxAge - Math.max(0, age));
      if (accuracy > 50) {
        waiting(
          "Waiting for better accuracy",
          "Location is accurate to about " +
            Math.ceil(accuracy) +
            " m. Enable precise location if available.",
        );
        return;
      }
      if (
        longitude < 103.5 ||
        longitude > 104.2 ||
        latitude < 1.1 ||
        latitude > 1.5
      ) {
        waiting(
          "Outside Singapore",
          "Guidance will start when you’re in the mapped area.",
        );
        return;
      }
      position({
        point: [longitude, latitude],
        accuracy,
        heading:
          speed !== 0 &&
          heading !== null &&
          Number.isFinite(heading) &&
          heading >= 0 &&
          heading <= 360
            ? heading % 360
            : null,
        time: timestamp,
      });
    }
    try {
      const handle = location.watchPosition(
        update,
        (error) => {
          if (id !== generation) return;
          if (error.code === 1) denied();
          else lost();
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      );
      if (id !== generation) location.clearWatch(handle);
      else {
        watch = handle;
        void keepAwake(id);
      }
    } catch {
      denied();
    }
  }
  document.addEventListener("visibilitychange", resume, { signal });
  signal.addEventListener("abort", pause, { once: true });
  resume();
}
