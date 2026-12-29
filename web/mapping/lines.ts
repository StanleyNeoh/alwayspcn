import { nationalMap } from "../public-map";
import { Layers3 } from "lucide";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  LngLat,
  Map as MapLibreMap,
} from "maplibre-gl";
import { icon } from "../icons";
import type { Panel } from "../panel";
import type { Preferences } from "../shell";
import type { Key, LinePlugin, Publication } from "./contract";
import type { Place } from "./landmarks";
import { layerMenu, link, miniKey, sources } from "./layer-menu";
import { mapLink } from "./view";

export function mountLines(
  surface: HTMLElement,
  map: MapLibreMap,
  panel: Panel,
  plugin: LinePlugin,
  trigger: HTMLButtonElement,
  preferences: Preferences,
  catalogue: (places?: Place[]) => void,
) {
  const id = "overlay-" + plugin.id;
  const ids = [id, id + "-dashed"];
  const credit = document.createElement("span");
  surface.querySelector(".credit")!.append(credit);
  const summary = document.createElement("button");
  summary.className = "mini-key";
  summary.hidden = true;
  summary.title = "Visible map layers";
  surface.append(summary);
  const info = document.createElement("section");
  info.ariaLabel = plugin.name;
  info.className = "places layer-panel";
  const legend = document.createElement("strong");
  const heading = document.createElement("h2");
  const details = document.createElement("p");
  const refs = document.createElement("div");
  const evidence = document.createElement("div");
  evidence.className = "evidence";
  const controls = document.createElement("div");
  controls.className = "line-controls";
  controls.innerHTML =
    '<label>Show paths<input type="checkbox" checked></label><div class="line-groups"></div>' +
    '<label>Opacity<input type="range" min="0" max="100" value="100"><output>100%</output></label>' +
    '<label>Layer order<select><option value="below">Below labels</option><option value="above">Above labels</option></select></label>';
  if (nationalMap()) {
    const advanced = document.createElement("details");
    advanced.className = "layer-settings";
    advanced.innerHTML = "<summary>Appearance</summary>";
    advanced.append(...Array.from(controls.children).slice(2));
    controls.append(advanced);
  }
  const groups = controls.querySelector<HTMLElement>(".line-groups")!;
  const [visible, opacity] = controls.querySelectorAll("input");
  const amount = controls.querySelector("output")!;
  const order = controls.querySelector("select")!;
  info.append(legend, heading, details, refs, controls, evidence);
  trigger.className = "line-trigger";
  trigger.style.setProperty("--line", plugin.color);
  function label(text: string) {
    if (!nationalMap()) {
      trigger.textContent = text;
      return;
    }
    trigger.ariaLabel = trigger.title = text;
    const span = document.createElement("span");
    span.textContent = "Layers";
    trigger.replaceChildren(icon(Layers3, 20), span);
  }
  label(nationalMap() ? "Map layers" : plugin.name);
  legend.textContent = plugin.name;
  const choices = new Map<string, boolean>();
  let options: Key[] = [];
  let menuStamp = "",
    sourceStamp = "",
    catalogVersion = "";
  let pending = new URLSearchParams(location.hash.slice(1)).get(plugin.id);
  let selected: string | number | undefined;
  let request: AbortController | undefined;
  let lookup: AbortController | undefined;
  let current: Publication | null = null;
  let sync = () => {};
  function open() {
    panel.open(info, trigger, reset);
  }
  trigger.onclick = summary.onclick = open;

  function before() {
    const labels = map
      .getStyle()
      .layers.find((layer) => layer.type === "symbol");
    order.disabled = !labels;
    order.title = labels ? "" : "Labels are part of the basemap image";
    return order.value === "below" ? labels?.id : undefined;
  }
  function reorder() {
    for (const layer of ids)
      if (map.getLayer(layer)) map.moveLayer(layer, before());
  }
  let preview = false;
  const strength = () => (opacity.valueAsNumber / 100) * (preview ? 0.38 : 1);
  function sketch(event: Event) {
    preview = !!(event as CustomEvent<boolean>).detail;
    changeOpacity();
  }
  map.getContainer().addEventListener("sketch-preview", sketch);
  function changeOpacity() {
    amount.value = opacity.value + "%";
    for (const layer of ids)
      if (map.getLayer(layer))
        map.setPaintProperty(layer, "line-opacity", strength());
  }
  order.onchange = reorder;
  opacity.oninput = changeOpacity;
  visible.onchange = () => {
    if (!visible.checked) {
      request?.abort();
      render(null);
    }
    void refresh();
  };
  controls.addEventListener("change", () =>
    preferences.save({
      visible: visible.checked,
      order: order.value,
      opacity: opacity.valueAsNumber,
      groups: Object.fromEntries(choices),
    }),
  );
  function clear() {
    for (const layer of ids) if (map.getLayer(layer)) map.removeLayer(layer);
    if (map.getSource(id)) map.removeSource(id);
  }
  function highlight() {
    const stroke: ExpressionSpecification = ["get", "stroke"];
    for (const layer of ids)
      if (map.getLayer(layer))
        map.setPaintProperty(
          layer,
          "line-color",
          selected === undefined
            ? stroke
            : ["case", ["==", ["id"], selected], "#4450e6", stroke],
        );
    legend.style.setProperty(
      "--line",
      selected === undefined ? plugin.color : "#4450e6",
    );
  }
  function reset() {
    selected = undefined;
    legend.textContent = current?.sources ? "Map layers" : plugin.name;
    heading.textContent = details.textContent = "";
    refs.replaceChildren();
    controls.hidden = false;
    highlight();
  }

  function draw() {
    if (!visible.checked || !current || current.freshness === "expired") return;
    const keys = new Map(options.map((g) => [g.id, g]));
    const features = [];
    for (const f of current.data.features) {
      const kind = f.properties?.source ?? "";
      if (!choices.get(kind)) continue;
      const group = keys.get(kind);
      features.push({
        ...f,
        properties: {
          stroke: group?.color ?? plugin.color,
          dash: !!group?.dashed,
        },
      });
    }
    const data = { type: "FeatureCollection" as const, features };
    const source = map.getSource<GeoJSONSource>(id);
    if (source) source.setData(data);
    else {
      map.addSource(id, { type: "geojson", data });
      ids.forEach((layer, i) => {
        map.addLayer(
          {
            id: layer,
            type: "line",
            source: id,
            filter: ["==", ["get", "dash"], !!i],
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-opacity": strength(),
              "line-color": ["get", "stroke"],
              "line-width": [
                "interpolate",
                ["linear"],
                ["zoom"],
                9,
                1.1,
                11,
                1.95,
                14,
                3.7,
                17,
                6,
              ],
              ...(i ? { "line-dasharray": [1.7, 1.7] } : {}),
            },
          },
          before(),
        );
      });
    }
    highlight();
    summary.hidden = !current.sources;
    if (!summary.hidden) miniKey(summary, options, choices);
  }

  function catalog(pub: Publication | null) {
    const version = pub?.places ? pub.version : "";
    if (catalogVersion === version) return;
    catalogVersion = version;
    lookup?.abort();
    catalogue();
    if (!pub?.places) return;
    const c = (lookup = new AbortController());
    pub
      .places(AbortSignal.any([c.signal, AbortSignal.timeout(15000)]))
      .then((items) => {
        if (!c.signal.aborted) catalogue(items);
      })
      .catch(() => {
        if (!c.signal.aborted) catalogVersion = "";
      });
  }
  function render(pub: Publication | null, reason = "Outside coverage") {
    const changed = current?.version !== pub?.version;
    current = pub;
    const state = pub
      ? { fresh: "Fresh", stale: "Stale", expired: "Expired" }[pub.freshness]
      : reason;
    const title = nationalMap() || pub?.sources ? "Map layers" : plugin.name;
    if (
      changed ||
      (selected !== undefined &&
        !pub?.data.features.some((f) => f.id === selected))
    )
      reset();
    label(
      title +
        (pub?.freshness === "fresh" || !visible.checked ? "" : " · " + state),
    );
    trigger.classList.toggle(
      "attention",
      visible.checked && pub?.freshness !== "fresh",
    );
    trigger.classList.toggle("off", !pub || pub.freshness === "expired");
    if (!nationalMap() && pub?.sources) trigger.prepend(icon(Layers3, 18));
    if (!pub || pub.freshness === "expired") {
      groups.replaceChildren();
      credit.replaceChildren();
      summary.hidden = true;
      menuStamp = sourceStamp = "";
      clear();
      reset();
      evidence.textContent = visible.checked
        ? state + " · Paths hidden."
        : "Paths hidden.";
      // Hiding a layer doesn't disable the plugin or local search.
      if (
        visible.checked ||
        pub?.freshness === "expired" ||
        reason === "Unavailable"
      )
        catalog(null);
      return;
    }
    catalog(pub);
    const stamp = JSON.stringify([
      pub.version,
      pub.freshness,
      pub.sources,
      pub.notice,
    ]);
    if (sourceStamp !== stamp) {
      sourceStamp = stamp;
      sources(pub, state, credit, evidence, open);
    }
    options = pub.sources
      ? (pub.groups ?? [])
      : [
          { id: "", label: pub.source, color: plugin.color, visible: true },
          ...(pub.groups ?? []),
        ];
    for (const g of options)
      if (!choices.has(g.id)) choices.set(g.id, g.visible);
    const target =
      pending &&
      pub.data.features.find((f) => pending === pub.version + "." + f.id);
    if (target) choices.set(target.properties?.source ?? "", true);
    const next = JSON.stringify([options, pub.presets]);
    if (menuStamp !== next) {
      menuStamp = next;
      sync = layerMenu(groups, options, pub.presets, choices, () => {
        draw();
        if (current?.partial) void refresh();
      });
    } else sync();
    draw();
  }
  async function refresh() {
    // Layer visibility is separate from local search. Recheck the catalogue
    // even after a reload with the line display switched off.
    if (!visible.checked && !(nationalMap() && plugin.initialGroups)) return;
    request?.abort();
    const c = (request = new AbortController());
    const b = map.getBounds();
    try {
      const selectedGroups = !visible.checked
        ? []
        : pending
          ? undefined
          : choices.size
            ? [...choices.keys()].filter((k) => choices.get(k))
            : plugin.initialGroups;
      const pub = await plugin.load(
        [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
        AbortSignal.any([c.signal, AbortSignal.timeout(15000)]),
        selectedGroups,
      );
      if (c.signal.aborted) return;
      render(pub);
      if (visible.checked && pending && pub) {
        const feature = pub.data.features.find(
          (f) => pending === pub.version + "." + f.id,
        );
        pending = null;
        if (feature) inspect(feature.id, map.getCenter());
      }
    } catch {
      if (!c.signal.aborted) render(null, "Unavailable");
    }
  }
  function inspect(fid: unknown, point: LngLat) {
    if (!current || current.freshness === "expired") return;
    const feature = current.data.features.find((f) => f.id === fid);
    if (!feature?.properties) return;
    const {
      title,
      detail,
      evidence: reference,
    } = plugin.describe(feature.properties);
    open();
    const share = link("Segment link", "");
    share.href =
      mapLink(map, point) + "&" + plugin.id + "=" + current.version + "." + fid;
    heading.textContent = title;
    details.textContent = detail;
    if (reference?.url.startsWith("https://"))
      refs.append(link(reference.label, reference.url));
    refs.append(share);
    controls.hidden = true;
    selected = feature.id;
    highlight();
  }
  const click = map.on("click", (event) => {
    if (
      surface.querySelector(".workspace-panel .map-sketch") ||
      !map.getLayer(id) ||
      !opacity.valueAsNumber
    )
      return;
    const { x, y } = event.point;
    const [hit] = map.queryRenderedFeatures(
      [
        [x - 5, y - 5],
        [x + 5, y + 5],
      ],
      { layers: ids },
    );
    if (hit) inspect(hit.id, event.lngLat);
  });
  const style = map.on("style.load", () => {
    before();
    if (current) draw();
    void refresh();
  });
  function apply(settings: Record<string, unknown>) {
    const {
      visible: show,
      order: position,
      opacity: value,
      groups: stored,
    } = settings;
    if (typeof show === "boolean") visible.checked = show;
    if (position === "above" || position === "below") order.value = position;
    if (typeof value === "number" && value >= 0 && value <= 100)
      opacity.valueAsNumber = value;
    if (stored && typeof stored === "object")
      for (const [k, v] of Object.entries(stored))
        if (typeof v === "boolean") choices.set(k, v);
    changeOpacity();
    if (!visible.checked) {
      request?.abort();
      render(null);
    }
    if (map.getStyle()?.layers?.length) {
      reorder();
      void refresh();
    }
  }
  const stop = preferences.onRestore(apply);
  const timer = setInterval(refresh, 60000);
  const move = map.on("moveend", refresh);
  apply(preferences.read());
  return () => {
    stop();
    map.getContainer().removeEventListener("sketch-preview", sketch);
    click.unsubscribe();
    move.unsubscribe();
    style.unsubscribe();
    if (info.isConnected) panel.close();
    credit.remove();
    summary.remove();
    trigger.remove();
    clear();
    clearInterval(timer);
    request?.abort();
    lookup?.abort();
    catalogue();
  };
}
