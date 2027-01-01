import {
  ArrowUpLeft,
  ArrowUpRight,
  Bike,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Footprints,
  LocateFixed,
  LocateOff,
  MapPin,
  Navigation,
  Route as RouteIcon,
  RotateCcw,
  Signpost,
  TriangleAlert,
  type IconNode,
} from "lucide";
import { icon } from "../icons";
import type { Heading } from "../mapping/contract";
import type { Mode } from "./graph";
import type { Cue, guidance } from "./guidance";
import { distanceLabel } from "./stops";
import { voiceGuidance } from "./voice";

const arrows: Record<Cue["kind"], IconNode> = {
  left: CornerUpLeft,
  right: CornerUpRight,
  "bear-left": ArrowUpLeft,
  "bear-right": ArrowUpRight,
  "turn-around": RotateCcw,
  walk: Footprints,
  waypoint: MapPin,
  destination: Flag,
  direction: TriangleAlert,
};

type OnRoute = Extract<
  ReturnType<ReturnType<typeof guidance>>,
  { status: "on" }
>;

export function navigationView(
  root: HTMLElement,
  mode: Mode,
  destination: string | undefined,
  signal: AbortSignal,
  close: () => void,
  speech?: SpeechSynthesis,
) {
  const panel = document.createElement("section");
  panel.className = "live-navigation";
  panel.ariaLabel = "Live navigation";
  panel.innerHTML = `
    <div class="nav-header">
      <div><span></span><small class="nav-direction"></small></div>
      <button aria-label="Voice guidance" hidden></button>
    </div>
    <div class="nav-cue">
      <div class="nav-arrow"></div>
      <div class="nav-prompt">
        <div class="nav-ahead"></div>
        <strong role="status"></strong>
        <div class="nav-detail"></div>
      </div>
    </div>
    <div class="nav-walk" hidden>Walk your bike on this section</div>
    <div class="nav-stats" hidden>
      <div><b></b>Time left</div><div><b></b>Distance left</div><div><b></b>Arrival</div>
    </div>
    <div class="nav-actions">
      <button class="nav-camera"></button>
      <button class="nav-reroute" hidden>Reroute now</button>
      <button class="nav-end">End navigation</button>
    </div>`;
  root.append(panel);
  const dialog = root.closest("dialog")!;
  dialog.scrollTop = 0;
  const label = panel.querySelector<HTMLElement>(".nav-header span")!;
  const direction = panel.querySelector<HTMLElement>(".nav-direction")!;
  const audio = panel.querySelector<HTMLButtonElement>(".nav-header button")!;
  const voice = voiceGuidance(audio, signal, speech);
  const arrow = panel.querySelector<HTMLElement>(".nav-arrow")!;
  const ahead = panel.querySelector<HTMLElement>(".nav-ahead")!;
  const text = panel.querySelector<HTMLElement>(".nav-prompt strong")!;
  const detail = panel.querySelector<HTMLElement>(".nav-detail")!;
  const dismount = panel.querySelector<HTMLElement>(".nav-walk")!;
  const stats = panel.querySelector<HTMLElement>(".nav-stats")!;
  const [time, distance, arrival] = stats.querySelectorAll("b");
  const camera = panel.querySelector<HTMLButtonElement>(".nav-camera")!;
  const recenter = document.createElement("button");
  recenter.className = "nav-recenter";
  recenter.title = recenter.ariaLabel = "Recenter";
  recenter.append(icon(LocateFixed, 19));
  recenter.onclick = () => camera.click();
  dialog.querySelector(".panel-bar")!.append(recenter);
  const reroute = panel.querySelector<HTMLButtonElement>(".nav-reroute")!;
  const end = panel.querySelector<HTMLButtonElement>(".nav-end")!;
  end.onclick = close;
  end.focus({ preventScroll: true });
  const cycling = mode === "cycling";
  const clock = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  let shape: IconNode | undefined;
  function display(
    symbol: IconNode,
    title: string,
    subtitle = "",
    prefix = "",
    caution = false,
  ) {
    if (shape !== symbol) arrow.replaceChildren(icon(symbol, 40));
    shape = symbol;
    if (text.textContent !== title) text.textContent = title;
    dialog.dataset.guidance = prefix ? title + " · " + prefix : title;
    ahead.textContent = prefix;
    detail.textContent = subtitle;
    panel.classList.toggle("caution", caution);
    stats.hidden = dismount.hidden = reroute.hidden = true;
  }
  function follow(enabled: boolean) {
    recenter.hidden = enabled;
    camera.title = enabled
      ? "Show the whole route"
      : "Restore position, heading and zoom";
    camera.replaceChildren(
      icon(enabled ? RouteIcon : LocateFixed, 18),
      enabled ? "Overview" : "Recenter",
    );
  }
  follow(true);
  label.replaceChildren(
    icon(cycling ? Bike : Footprints),
    "Preparing navigation",
  );
  display(
    Navigation,
    "Loading local map…",
    "Live directions stay on this device.",
  );
  return {
    camera,
    reroute,
    follow,
    remove() {
      delete dialog.dataset.guidance;
      recenter.remove();
      panel.remove();
    },
    waiting(title: string, message: string) {
      voice.reset();
      direction.textContent = "";
      label.replaceChildren(icon(LocateOff, 18), "Live navigation");
      display(LocateFixed, title, message, "", true);
    },
    accuracy(metres: number) {
      label.replaceChildren(
        icon(cycling ? Bike : Footprints),
        "Live · ±" + Math.ceil(metres) + " m",
      );
    },
    direction(heading?: Heading) {
      let text = "";
      if (heading) {
        const angle = Math.round(heading.bearing) % 360;
        const cardinal = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
          Math.round(angle / 45) % 8
        ];
        text =
          (heading.source === "compass" ? "Facing " : "Moving ") +
          cardinal +
          " · " +
          angle +
          "°";
      }
      if (direction.textContent !== text) direction.textContent = text;
    },
    off(gap: number, busy: boolean, error?: string, joining = false) {
      const title = joining ? "Join the route" : "Off route";
      display(
        Signpost,
        busy ? "Rerouting…" : title,
        error ||
          (joining
            ? "The mapped path is " +
              distanceLabel(gap) +
              " away. Check access before joining."
            : Number.isFinite(gap)
              ? distanceLabel(gap) + " from the route"
              : "Return to the route."),
        "",
        true,
      );
      reroute.hidden = busy;
      if (!busy) voice.announce(title, title + ".");
    },
    on(state: OnRoute) {
      const { cue, remaining, minutes } = state;
      const check = cue.kind === "direction";
      const now = state.ahead <= (cycling ? 15 : 8);
      const prefix = check
        ? ""
        : now
          ? "Now"
          : "In " + distanceLabel(state.ahead);
      const road = cue.kind === "destination" ? destination : cue.road;
      display(arrows[cue.kind], cue.text, road ?? "", prefix, check);
      const walkAhead = !!cue.walk && state.ahead <= 80;
      dismount.hidden = !state.dismount && !walkAhead;
      dismount.textContent = state.dismount
        ? "Walk your bike on this section"
        : "Walk your bike after the turn";
      stats.hidden = false;
      time.textContent = minutes + " min";
      distance.textContent = distanceLabel(remaining);
      arrival.textContent = clock.format(Date.now() + minutes * 60000);
      const phase = now
        ? "now"
        : state.ahead <= (cycling ? 100 : 50)
          ? "near"
          : "far";
      voice.announce(
        check ? "check" : [cue.at, phase, state.dismount, walkAhead].join("-"),
        (state.dismount ? "Walk your bike. " : "") +
          (prefix ? prefix + ", " : "") +
          cue.text +
          (cue.road ? " onto " + cue.road : "") +
          "." +
          (walkAhead ? " Walk your bike after the turn." : ""),
      );
    },
    resetVoice: voice.reset,
    finish(title: string, explanation: string, arrived: boolean) {
      if (arrived) voice.announce("arrived", title);
      else voice.reset();
      label.replaceChildren(
        icon(arrived ? Flag : LocateOff, 18),
        "Navigation ended",
      );
      display(arrived ? Flag : LocateOff, title, explanation, "", !arrived);
      direction.textContent = "";
      audio.hidden = camera.hidden = recenter.hidden = true;
      end.textContent = arrived ? "Done" : "Back to route";
      end.focus({ preventScroll: true });
    },
  };
}
