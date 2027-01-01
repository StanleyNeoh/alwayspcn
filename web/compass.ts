// WebKit provides north directly. A relative alpha alone has an arbitrary
// starting direction and must never be shown as a compass bearing.
type Reading = Pick<
  DeviceOrientationEvent,
  "alpha" | "beta" | "gamma" | "absolute" | "type"
> & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

const degrees = (angle: number) => ((angle % 360) + 360) % 360;
export const turn = (from: number, to: number) =>
  degrees(to - from + 180) - 180;

export function compassBearing(event: Reading, screenAngle: number) {
  const {
    webkitCompassHeading: north,
    webkitCompassAccuracy: accuracy,
    alpha,
    beta,
    gamma,
  } = event;
  if (north != null) {
    if (
      !Number.isFinite(north) ||
      north < 0 ||
      north > 360 ||
      (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0))
    )
      return null;
    return degrees(north + screenAngle);
  }
  if (!event.absolute && event.type !== "deviceorientationabsolute")
    return null;
  if (alpha == null || !Number.isFinite(alpha) || alpha < 0 || alpha > 360)
    return null;
  if (
    beta == null ||
    gamma == null ||
    !Number.isFinite(beta) ||
    !Number.isFinite(gamma)
  )
    return degrees(screenAngle - alpha);

  // Device orientation is an intrinsic Z-X'-Y'' rotation. Project the
  // screen's right edge onto the horizontal plane. Its perpendicular
  // stays well defined even with the top edge pointing straight up.
  const rad = Math.PI / 180;
  const s = screenAngle * rad,
    b = beta * rad,
    g = gamma * rad;
  const east = Math.cos(s) * Math.cos(g);
  const northward =
    Math.cos(s) * Math.sin(b) * Math.sin(g) - Math.sin(s) * Math.cos(b);
  if (Math.hypot(east, northward) < 0.1) return degrees(screenAngle - alpha);
  return degrees(Math.atan2(-northward, east) / rad - alpha);
}

/** Call directly from the initiating tap. Access to orientation is optional
 * and a denied or unsupported sensor must never prevent GPS navigation. */
export function watchCompass(
  changed: (bearing: number | null) => void,
  signal: AbortSignal,
) {
  if (
    signal.aborted ||
    !window.isSecureContext ||
    !window.DeviceOrientationEvent
  )
    return;
  const sensor =
    window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?(absolute: boolean): Promise<PermissionState>;
    };
  let listeners: AbortController | undefined;
  let frame: number | undefined;
  let previous: number | null = null;
  let target = 0;
  let last: Reading | undefined;

  function clear() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    last = undefined;
    if (previous !== null) changed(null);
    previous = null;
  }
  function step() {
    frame = undefined;
    if (previous === null) return;
    const delta = turn(previous, target);
    if (Math.abs(delta) <= 1) previous = target;
    else {
      previous = degrees(previous + delta * 0.35);
      frame = requestAnimationFrame(step);
    }
    changed(previous);
  }
  function read(event: Reading) {
    // Some browsers emit relative and absolute events at the same time.
    if (
      !event.absolute &&
      event.type !== "deviceorientationabsolute" &&
      event.webkitCompassHeading == null
    )
      return;
    const value = compassBearing(
      event,
      screen.orientation?.angle ?? window.orientation ?? 0,
    );
    if (value === null) {
      // An unsupported event stream can report null while the other stream
      // provides a good heading, particularly on returning to the tab.
      if (last?.type === event.type) clear();
      return;
    }
    last = event;
    target = value;
    if (previous === null) {
      previous = value;
      changed(value);
    } else if (frame === undefined && Math.abs(turn(previous, value)) >= 1.5) {
      frame = requestAnimationFrame(step);
    }
  }
  function pause() {
    listeners?.abort();
    listeners = undefined;
    clear();
  }
  function resume() {
    pause();
    if (document.hidden || signal.aborted) return;
    listeners = new AbortController();
    const options = { signal: listeners.signal };
    window.addEventListener("deviceorientation", read, options);
    window.addEventListener("deviceorientationabsolute", read, options);
    const rotate = () => {
      if (last) read(last);
    };
    if (screen.orientation?.addEventListener)
      screen.orientation.addEventListener("change", rotate, options);
    else window.addEventListener("orientationchange", rotate, options);
  }
  async function start() {
    try {
      if (
        sensor.requestPermission &&
        (await sensor.requestPermission(true)) !== "granted"
      )
        return;
      if (signal.aborted) return;
      document.addEventListener("visibilitychange", resume, { signal });
      signal.addEventListener("abort", pause, { once: true });
      resume();
    } catch {
      pause();
    }
  }
  void start();
}
