import { ChevronDown, ExternalLink, Layers3 } from "lucide";
import { icon } from "../icons";
import type { Key, Publication } from "./contract";
import { legendEntries } from "./legend";

export function link(label: string, url: string) {
  const a = document.createElement("a");
  if (url.startsWith("https://") || url.startsWith("/api/")) a.href = url;
  a.textContent = label;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

export function sources(
  pub: Publication,
  credit: HTMLElement,
  evidence: HTMLElement,
  open: () => void,
) {
  credit.replaceChildren();
  evidence.replaceChildren();
  const button = document.createElement("button");
  button.textContent = "Data sources";
  const list = document.createElement("details");
  list.className = "source-list";
  const title = document.createElement("summary");
  title.textContent = "Data sources & licences";
  list.append(title);
  for (const item of pub.sources) {
    const source = document.createElement("div");
    const date = document.createElement("small");
    date.textContent =
      item.freshness +
      " · Accessed " +
      item.accessed +
      (item.modified ? " · Source dated " + item.modified.slice(0, 10) : "") +
      (item.checked !== item.accessed ? " · Checked " + item.checked : "");
    source.append(
      link(item.attribution, item.sourceUrl),
      date,
      link(item.licence, item.licenceUrl),
    );
    if (item.download && item.freshness !== "expired")
      source.append(" · ", link(item.download.label, item.download.url));
    list.append(source);
  }
  if (
    pub.reference &&
    !pub.sources.some((s) => s.sourceUrl === pub.reference?.url)
  ) {
    const entry = link(pub.reference.label, pub.reference.url);
    entry.append(icon(ExternalLink, 14));
    list.append(entry);
  }
  list.append("Release " + pub.version.slice(0, 10));
  button.onclick = () => {
    open();
    list.open = true;
    title.focus();
    title.scrollIntoView({ block: "nearest" });
  };
  const gov = pub.sources.find((s) =>
    s.sourceUrl.startsWith("https://data.gov.sg/"),
  );
  if (gov) credit.append(link("data.gov.sg", gov.licenceUrl), " · ");
  credit.append(button);
  if (pub.notice) evidence.append(pub.notice);
  evidence.append(list);
}

export function layerMenu(
  groups: HTMLElement,
  options: Key[],
  presets: Publication["presets"],
  choices: Map<string, boolean>,
  redraw: () => void,
) {
  groups.replaceChildren();
  const checks = new Map<string, HTMLInputElement>();
  const select = document.createElement("select");
  const hint = document.createElement("p");
  function reflect() {
    const selected = presets?.options.find((p) =>
      options.every((g) => p.ids.includes(g.id) === choices.get(g.id)),
    );
    select.value = selected?.label ?? "";
    hint.textContent = selected?.detail ?? "Custom selection";
    if (options.some((g) => g.zoomIn && choices.get(g.id)))
      hint.append(" Zoom in for the detailed layers.");
    checks.forEach((check, id) => (check.checked = !!choices.get(id)));
  }
  if (presets) {
    const label = document.createElement("label");
    label.append(presets.label, select);
    select.ariaLabel = presets.label;
    select.add(new Option("Custom", ""));
    select.options[0].disabled = true;
    for (const p of presets.options) select.add(new Option(p.label));
    select.onchange = () => {
      const preset = presets.options.find((p) => p.label === select.value);
      if (!preset) return;
      for (const key of checks.keys())
        choices.set(key, preset.ids.includes(key));
      reflect();
      redraw();
    };
    groups.append(label, hint);
  }
  let previous: string | undefined;
  let container: HTMLElement = groups;
  for (const group of options) {
    if (group.section && group.section !== previous) {
      container = document.createElement("details");
      const heading = document.createElement("summary");
      heading.textContent = group.section;
      container.append(heading);
      groups.append(container);
      previous = group.section;
    }
    const label = document.createElement("label");
    label.style.setProperty("--line", group.color);
    const check = document.createElement("input");
    check.type = "checkbox";
    checks.set(group.id, check);
    label.className = "line-key" + (group.dashed ? " dashed" : "");
    check.onchange = () => {
      choices.set(group.id, check.checked);
      reflect();
      redraw();
    };
    const title = document.createElement("span");
    title.textContent = group.label;
    label.append(title);
    if (group.detail) {
      const detail = document.createElement("small");
      detail.textContent = group.detail;
      check.ariaLabel = group.label;
      check.ariaDescription = group.detail;
      title.append(detail);
    }
    if (group.zoomIn) {
      const zoom = document.createElement("small");
      zoom.textContent = "Zoom in";
      check.ariaLabel = group.label;
      label.append(zoom);
    }
    label.append(check);
    container.append(label);
  }
  reflect();
  return reflect;
}

export function mapLegend(open: () => void) {
  const element = document.createElement("details");
  element.className = "map-legend";
  element.hidden = true;
  element.open = matchMedia(
    "(min-width: 721px) and (min-height: 560px)",
  ).matches;
  const heading = document.createElement("summary");
  const samples = document.createElement("span");
  samples.ariaHidden = "true";
  heading.append(samples, "Map legend", icon(ChevronDown, 16));
  const list = document.createElement("ul");
  const manage = document.createElement("button");
  manage.append(icon(Layers3, 16), "Manage layers");
  manage.onclick = open;
  element.append(heading, list, manage);
  return {
    element,
    update(enabled: Key[]) {
      const entries = legendEntries(enabled);
      element.hidden = !entries.length;
      samples.replaceChildren();
      list.replaceChildren();
      entries.forEach(({ color, dashed, labels }, index) => {
        const row = document.createElement("li");
        row.style.setProperty("--line", color);
        row.className = dashed ? "dashed" : "";
        const label = document.createElement("span");
        label.textContent = labels[0];
        for (const name of labels.slice(1)) {
          const source = document.createElement("small");
          source.textContent = name;
          label.append(source);
        }
        row.append(label);
        list.append(row);
        if (index < 3) {
          const sample = document.createElement("i");
          sample.style.background = color;
          samples.append(sample);
        }
      });
    },
  };
}
