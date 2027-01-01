import { CloudRain, MapPin } from "lucide";
import { icon } from "../icons";
import { Marker, type Map } from "maplibre-gl";
import type { Preferences, ToolButton } from "../shell";
import type { Panel } from "../panel";
import type { PointLayer } from "./contract";

export function mountPoints(
  surface: HTMLElement,
  map: Map,
  panel: Panel,
  plugin: PointLayer,
  { trigger, placement }: ToolButton,
  settings: Preferences,
) {
  trigger.className = "line-trigger off";
  trigger.style.setProperty("--line", plugin.color);
  trigger.ariaLabel = trigger.title = plugin.name;
  const label = document.createElement("span");
  label.textContent = plugin.name;
  trigger.append(icon(plugin.buttonIcon === "cloud-rain" ? CloudRain : MapPin), label);
  const content = document.createElement("section");
  content.className = "places";
  content.ariaLabel = plugin.name;
  content.innerHTML = `<h2></h2><div class="line-controls"><label><input type="checkbox"></label></div>
    <p></p><p aria-live="polite"></p><h3></h3>`;
  content.querySelector("h2")!.textContent = plugin.name;
  content.querySelector("label")!.prepend("Show " + plugin.name);
  content.querySelector(".line-controls")!.append(placement);
  content.querySelector("p")!.textContent = plugin.hint;
  const show = content.querySelector("input")!;
  const status = content.querySelector("[aria-live]")!;
  const detail = content.querySelector("h3")!;
  const credit = document.createElement("span");
  surface.querySelector(".credit")!.append(credit);
  const open = () => panel.open(content, trigger, () => {});
  trigger.onclick = open;

  const markers: Marker[] = [];
  let request: AbortController | undefined;
  function clear() {
    request?.abort();
    for (const marker of markers.splice(0)) marker.remove();
    credit.replaceChildren();
    status.textContent = detail.textContent = "";
    trigger.classList.add("off");
  }
  async function update() {
    clear();
    if (!show.checked) return;
    status.textContent = "Loading…";
    const controller = (request = new AbortController());
    try {
      const data = await plugin.snapshot(AbortSignal.any([
        controller.signal, AbortSignal.timeout(10000),
      ]));
      if (controller.signal.aborted) return;
      for (const point of data.points) {
        const element = document.createElement("button");
        element.className = "point-marker";
        element.style.background = point.color;
        element.textContent = point.symbol;
        element.onclick = (event) => {
          event.stopPropagation();
          detail.textContent = point.label;
          open();
        };
        const marker = new Marker({ element }).setLngLat(point.at);
        markers.push(marker);
        marker.addTo(map);
        element.ariaLabel = point.label;
      }
      status.textContent = data.summary;
      const source = document.createElement("a");
      source.href = data.url;
      source.textContent = data.source;
      const licence = document.createElement("a");
      licence.href = data.licenceUrl;
      licence.textContent = "Licence";
      source.target = licence.target = "_blank";
      credit.append(source, " · " + data.summary + " · Accessed " + data.accessed + " · ", licence);
      trigger.classList.remove("off");
    } catch {
      if (controller.signal.aborted) return;
      clear();
      show.checked = false;
      settings.save({ visible: false });
      status.textContent = "Unavailable. Try again later.";
    }
  }
  show.onchange = () => {
    settings.save({ visible: show.checked });
    update();
  };
  function restore({ visible }: Record<string, unknown>) {
    if (show.checked === (visible === true)) return;
    show.checked = visible === true;
    update();
  }
  const stop = settings.onRestore(restore);
  restore(settings.read());
  return () => {
    stop();
    clear();
    if (content.isConnected) panel.close();
    credit.remove();
    trigger.remove();
  };
}
