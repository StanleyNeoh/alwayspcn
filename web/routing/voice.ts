import type { Sketch } from "../mapping/contract";
import { guidance } from "./guidance";
import type { Progress, Route } from "./progress";

export function mountGuidance(
  content: HTMLElement,
  map: Sketch,
  signal: AbortSignal,
) {
  const end = content.querySelector("button")!;
  const controls = document.createElement("div");
  controls.className = "route-options";
  const voice = document.createElement("button");
  const center = document.createElement("button");
  center.textContent = "Recenter";
  const instruction = document.createElement("div");
  instruction.setAttribute("aria-live", "polite");
  end.after(controls, instruction);
  controls.append(end, voice, center);

  let current: Route;
  let next: ReturnType<typeof guidance>;
  let enabled = false;
  let active: SpeechSynthesisUtterance | undefined;
  const speech = window.speechSynthesis;
  function stop() {
    if (!active) return;
    active = undefined;
    speech.cancel();
  }
  function unavailable() {
    enabled = false;
    voice.disabled = true;
    voice.textContent = "Voice unavailable";
  }
  function say(text: string) {
    if (!enabled || !text || signal.aborted) return;
    stop();
    try {
      const prompt = new SpeechSynthesisUtterance(text);
      prompt.lang = "en-SG";
      active = prompt;
      prompt.onend = () => {
        if (active === prompt) active = undefined;
      };
      prompt.onerror = () => {
        if (active !== prompt) return;
        active = undefined;
        unavailable();
      };
      speech.speak(prompt);
    } catch {
      active = undefined;
      unavailable();
    }
  }
  voice.textContent = "Enable voice";
  if (!speech || !window.SpeechSynthesisUtterance) unavailable();
  voice.addEventListener(
    "click",
    () => {
      enabled = !enabled;
      voice.textContent = enabled ? "Mute voice" : "Enable voice";
      if (enabled) say(instruction.textContent ?? "");
      else stop();
    },
    { signal },
  );
  signal.addEventListener("abort", () => {
    stop();
    voice.disabled = center.disabled = true;
    center.onclick = null;
  });

  function render(route: Route, progress: Progress) {
    if (route !== current) {
      stop();
      current = route;
      next = guidance(route);
    }
    const point = progress.fix?.point;
    center.disabled = !point;
    center.onclick = point ? () => map.fit([point]) : null;
    const cue = next(progress);
    if (!cue) stop();
    const text = cue?.instruction ?? "";
    if (instruction.textContent !== text) instruction.textContent = text;
    if (cue?.announce) say(text);
  }
  return { render };
}
