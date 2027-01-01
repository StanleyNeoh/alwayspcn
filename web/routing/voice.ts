import { Volume2, VolumeX } from "lucide";
import { icon } from "../icons";

/** A trip can announce a cue only through a local English voice selected by
 * the browser. Never fall back to a remote synthesizer with street names. */
export function voiceGuidance(
  button: HTMLButtonElement,
  signal: AbortSignal,
  speech?: SpeechSynthesis,
) {
  let voice: SpeechSynthesisVoice | undefined;
  let enabled = false;
  let last = "";
  let current: SpeechSynthesisUtterance | undefined;
  let prompt: { key: string; text: string } | undefined;
  function stop() {
    if (current) speech?.cancel();
    current = undefined;
  }
  function say() {
    if (!enabled || !speech || !voice || !prompt || prompt.key === last) return;
    stop();
    const utterance = new SpeechSynthesisUtterance(prompt.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.onend = utterance.onerror = () => {
      if (current === utterance) current = undefined;
    };
    current = utterance;
    last = prompt.key;
    speech.speak(utterance);
  }
  function refresh() {
    const voices =
      speech
        ?.getVoices()
        .filter((v) => v.localService && /^en\b/i.test(v.lang)) ?? [];
    voice = voices.find((v) => v.lang === "en-SG") ?? voices[0];
    button.hidden = !voice || !window.SpeechSynthesisUtterance;
    if (button.hidden) enabled = false;
    button.ariaPressed = String(enabled);
    button.title = enabled ? "Mute voice guidance" : "Enable voice guidance";
    button.replaceChildren(icon(enabled ? Volume2 : VolumeX));
    if (!enabled) stop();
  }
  button.onclick = () => {
    enabled = !enabled;
    last = "";
    refresh();
    say();
  };
  speech?.addEventListener("voiceschanged", refresh, { signal });
  signal.addEventListener("abort", stop, { once: true });
  refresh();
  return {
    announce(key: string, text: string) {
      prompt = { key, text };
      say();
    },
    reset() {
      last = "";
      prompt = undefined;
      stop();
    },
  };
}
