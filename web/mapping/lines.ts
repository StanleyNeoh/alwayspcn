import type { Preferences } from "../shell";
import { mapLink } from "./view";
import type {
  ExpressionSpecification,
  LngLat,
  Map as MapLibreMap,
  GeoJSONSource,
} from "maplibre-gl";
import type { LinePlugin, Publication } from "./contract";
import type { Panel } from "../panel";

export function mountLines(
  surface: HTMLElement,
  map: MapLibreMap,
  panel: Panel,
  plugin: LinePlugin,
  trigger: HTMLButtonElement,
  preferences: Preferences,
) {
  const id = "overlay-" + plugin.id;
  const credit = document.createElement("span");
  const footer = surface.querySelector(".credit")!;
  footer.append(credit);
  const size = new ResizeObserver(() => {
    surface.style.setProperty(
      "--credit-height",
      footer.getBoundingClientRect().height + "px",
    );
  });
  size.observe(footer);
  const info = document.createElement("section");
  info.ariaLabel = plugin.name;
  info.className = "places";
  const heading = document.createElement("h2");
  const details = document.createElement("p");
  let pending = new URLSearchParams(location.hash.slice(1)).get(plugin.id);
  const linkToSegment = document.createElement("a");
  linkToSegment.target = "_blank";
  const citation = document.createElement("a");
  citation.target = "_blank";
  citation.rel = "noopener noreferrer";
  const evidence = document.createElement("p");

  trigger.className = "line-trigger";
  trigger.textContent = plugin.name;

  const legend = document.createElement("strong");
  const groups = document.createElement("div");
  groups.className = "line-groups";
  const choices = new Map<string, boolean>();
  legend.textContent = plugin.name;
  for (const item of [trigger, legend])
    item.style.setProperty("--line", plugin.color);
  const controls = document.createElement("div");
  controls.className = "line-controls";
  controls.innerHTML = `<label>Show paths<input type="checkbox" checked></label>
 <label>Opacity<input type="range" min="0" max="100" value="100"><span>100%</span></label>
 <label>Layer order<select><option value="below">Below labels</option><option value="above">Above labels</option></select></label>`;
  controls.firstElementChild!.after(groups);
  const [visible, opacity] = controls.querySelectorAll("input");
  const order = controls.querySelector("select")!;
  function restore({
    visible: show,
    order: position,
    opacity: amount,
    groups: stored,
  }: Record<string, unknown>) {
    if (typeof show === "boolean") visible.checked = show;
    if (position === "above" || position === "below") order.value = position;
    if (typeof amount === "number" && amount >= 0 && amount <= 100)
      opacity.valueAsNumber = amount;
    controls.querySelector("span")!.textContent = opacity.value + "%";
    if (stored && typeof stored === "object")
      for (const [key, value] of Object.entries(stored))
        if (typeof value === "boolean") choices.set(key, value);
  }
  controls.addEventListener("change", () =>
    preferences.save({
      visible: visible.checked,
      order: order.value,
      opacity: opacity.valueAsNumber,
      groups: Object.fromEntries(choices),
    }),
  );
  function before() {
    const labels = map
      .getStyle()
      .layers.find((layer) => layer.type === "symbol");
    order.disabled = !labels;
    order.title = labels ? "" : "Labels are part of the basemap image";
    return order.value === "below" ? labels?.id : undefined;
  }
  order.onchange = () => {
    if (map.getLayer(id)) map.moveLayer(id, before());
  };
  opacity.oninput = () => {
    controls.querySelector("span")!.textContent = opacity.value + "%";
    if (map.getLayer(id))
      map.setPaintProperty(id, "line-opacity", opacity.valueAsNumber / 100);
  };
  visible.onchange = () => {
    trigger.classList.toggle("off", !visible.checked);
    if (visible.checked) refresh();
    else {
      request?.abort();
      render(null);
    }
  };
  trigger.onclick = () => panel.open(info, trigger, reset);
  let selected: string | number | undefined;
  function highlight() {
    let color: string | ExpressionSpecification = plugin.color;
    for (const group of current?.groups ?? [])
      color = ["case", ["==", ["get", "source"], group.id], group.color, color];
    if (map.getLayer(id))
      map.setPaintProperty(
        id,
        "line-color",
        selected === undefined
          ? color
          : ["case", ["==", ["id"], selected], "#4450e6", color],
      );
    legend.style.setProperty(
      "--line",
      selected === undefined ? plugin.color : "#4450e6",
    );
  }
  function reset() {
    selected = undefined;
    legend.textContent = plugin.name;
    highlight();
    heading.textContent = "";
    details.textContent = "";
    linkToSegment.remove();
    citation.remove();
    controls.hidden = false;
  }
  info.append(legend, heading, details, controls, evidence);
  let current: Publication | null = null;
  function render(pub: Publication | null, reason = "Outside coverage") {
    if (current?.version !== pub?.version) reset();
    current = pub;
    const state = pub
      ? { fresh: "Fresh", stale: "Stale", expired: "Expired" }[pub.freshness]
      : reason;
    trigger.textContent =
      plugin.name +
      (pub?.freshness === "fresh" || !visible.checked ? "" : " · " + state);
    trigger.classList.toggle("off", !pub || pub.freshness === "expired");

    if (!pub || pub.freshness === "expired") groups.replaceChildren();
    credit.replaceChildren();
    evidence.replaceChildren();
    const source = map.getSource<GeoJSONSource>(id);
    if (!pub || pub.freshness === "expired") {
      if (source) {
        map.removeLayer(id);
        map.removeSource(id);
      }
      reset();
      evidence.textContent = visible.checked
        ? state + " · Paths hidden."
        : "Paths hidden.";
      return;
    }
    const link = document.createElement("a");
    link.href = pub.url;
    link.target = "_blank";
    link.textContent = pub.source;
    const links = document.createDocumentFragment();
    links.append(link);
    for (const item of pub.credits ?? []) {
      const extra = document.createElement("a");
      extra.href = item.url;
      extra.target = "_blank";
      extra.textContent = item.source;
      links.append(" · ", extra);
    }
    const licence = document.createElement("a");
    licence.href = pub.licenceUrl;
    licence.target = "_blank";
    licence.textContent = pub.licence;
    const shortLicence = licence.cloneNode(true) as HTMLAnchorElement;
    shortLicence.textContent = "Licence";
    shortLicence.title = pub.licence;
    credit.append(
      links.cloneNode(true),
      " · Accessed " + pub.accessed + " · ",
      shortLicence,
    );
    evidence.append(
      state + " · Accessed " + pub.accessed + " · ",
      links,
      " · ",
      licence,
      " · Version " + pub.version.slice(0, 10),
    );
    const options = [
      { id: "", label: pub.source, color: plugin.color, visible: true },
      ...(pub.groups ?? []),
    ];
    const target =
      pending &&
      pub.data.features.find((f) => pending === pub.version + "." + f.id);
    if (target) choices.set(target.properties?.source ?? "", true);
    const data = () => ({
      ...pub.data,
      features: pub.data.features.filter((f) =>
        choices.get(f.properties?.source ?? ""),
      ),
    });
    groups.replaceChildren();
    const selectedGroups = new Map<string, HTMLInputElement>();
    for (const group of options)
      if (!choices.has(group.id)) choices.set(group.id, group.visible);
    const presets = pub.presets;
    const select = document.createElement("select");
    const hint = document.createElement("p");
    function reflectChoices() {
      const preset = presets?.options.find((item) =>
        options.every(
          (group) => item.ids.includes(group.id) === choices.get(group.id),
        ),
      );
      select.value = preset?.label ?? "";
      hint.textContent = preset?.detail ?? "Custom selection";
    }
    if (presets) {
      const label = document.createElement("label");
      label.append(presets.label, select);
      select.ariaLabel = presets.label;
      select.add(new Option("Custom", ""));
      select.options[0].disabled = true;
      for (const item of presets.options)
        select.add(new Option(item.label, item.label));
      select.onchange = () => {
        const preset = presets.options.find(
          (item) => item.label === select.value,
        );
        if (!preset) return;
        for (const [key, check] of selectedGroups) {
          check.checked = preset.ids.includes(key);
          choices.set(key, check.checked);
        }
        reflectChoices();
        map.getSource<GeoJSONSource>(id)?.setData(data());
      };
      reflectChoices();
      groups.append(label, hint);
    }
    for (const group of options) {
      const label = document.createElement("label");
      label.style.setProperty("--line", group.color);
      const check = document.createElement("input");
      check.type = "checkbox";
      selectedGroups.set(group.id, check);
      label.className = "line-key";
      check.checked = choices.get(group.id)!;
      check.onchange = () => {
        choices.set(group.id, check.checked);
        reflectChoices();
        map.getSource<GeoJSONSource>(id)?.setData(data());
      };
      label.append(group.label, check);
      groups.append(label);
    }
    if (source) source.setData(data());
    else {
      map.addSource(id, { type: "geojson", data: data() });
      map.addLayer(
        {
          id,
          type: "line",
          source: id,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-opacity": opacity.valueAsNumber / 100,
            "line-color": plugin.color,
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 15, 6],
          },
        },
        before(),
      );
    }
    highlight();
  }
  let request: AbortController | undefined;
  async function refresh() {
    if (!visible.checked) return;
    request?.abort();
    const controller = (request = new AbortController());
    const b = map.getBounds();
    try {
      const pub = await plugin.load(
        [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      );
      if (controller.signal.aborted) return;
      render(pub);
      if (pending && pub) {
        const feature = pub.data.features.find(
          (f) => pending === pub.version + "." + f.id,
        );
        pending = null;
        if (feature) inspect(feature.id, map.getCenter());
      }
    } catch {
      if (!controller.signal.aborted) render(null, "Unavailable");
    }
  }
  const click = map.on("click", (event) => {
    if (surface.querySelector(".workspace-panel .map-sketch")) return;
    if (!map.getLayer(id) || !opacity.valueAsNumber) return;
    const { x, y } = event.point;
    const [hit] = map.queryRenderedFeatures(
      [
        [x - 5, y - 5],
        [x + 5, y + 5],
      ],
      { layers: [id] },
    );
    if (hit) inspect(hit.id, event.lngLat);
  });
  function inspect(fid: unknown, point: LngLat) {
    if (!current || current.freshness === "expired") return;
    const feature = current.data.features.find((f) => f.id === fid);
    if (!feature?.properties) return;
    const {
      title,
      detail,
      evidence: reference,
    } = plugin.describe(feature.properties);
    linkToSegment.href =
      mapLink(map, point) + "&" + plugin.id + "=" + current.version + "." + fid;
    linkToSegment.textContent = "Segment link";
    panel.open(info, trigger, reset);
    legend.textContent = plugin.name;
    heading.textContent = title;
    details.textContent = detail;
    details.after(linkToSegment);
    citation.remove();
    if (reference && reference.url.startsWith("https://")) {
      citation.href = reference.url;
      citation.textContent = reference.label;
      linkToSegment.before(citation);
    }
    controls.hidden = true;
    selected = feature.id;
    highlight();
  }
  const style = map.on("style.load", () => {
    before();
    if (current) render(current);
    refresh();
  });
  function apply(settings: Record<string, unknown>) {
    restore(settings);
    if (!visible.checked) {
      request?.abort();
      render(null);
    } else if (map.getStyle()?.layers?.length) {
      if (map.getLayer(id)) {
        map.setPaintProperty(id, "line-opacity", opacity.valueAsNumber / 100);
        map.moveLayer(id, before());
      }
      refresh();
    }
  }
  const stop = preferences.onRestore(apply);
  const timer = setInterval(refresh, 60000);

  const move = map.on("moveend", refresh);
  apply(preferences.read());
  return () => {
    stop();
    click.unsubscribe();
    move.unsubscribe();
    style.unsubscribe();
    if (info.isConnected) panel.close();
    credit.remove();
    trigger.remove();
    surface.style.removeProperty("--credit-height");
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
    size.disconnect();
    clearInterval(timer);
    request?.abort();
  };
}
