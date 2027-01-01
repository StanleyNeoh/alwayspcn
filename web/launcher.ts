import { ExternalLink, Menu, Puzzle, Smartphone } from "lucide";
import {
  buttonPlacement,
  mapButtonLimit,
  placeButton,
  toolLink,
} from "./tool-buttons";
import { icon } from "./icons";
import { pluginSettings } from "./plugin-settings";
import { accountTrigger, onAccountChange, showAccount } from "./account";
import type { Account } from "./auth";
import type { openWorkspace } from "./shell";
import { defaults, type Choices } from "./workspace";
import { library, Restricted, type Flags } from "./plugins";
import { catalog, resources } from "./catalog";
import "./launcher.css";

function mobileApps() {
  const apps = document.createElement("details");
  apps.className = "mobile-apps";
  const heading = document.createElement("summary");
  heading.append(icon(Smartphone), "Mobile apps");
  apps.append(heading);
  for (const [platform, url] of [
    ["iOS", process.env.APCN_IOS_APP_URL],
    ["Android", process.env.APCN_ANDROID_APP_URL],
  ] as const) {
    const row = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = "AlwaysPCN for " + platform;
    row.append(name);
    if (url) {
      const download = document.createElement("a");
      download.href = url;
      download.target = "_blank";
      download.rel = "noopener noreferrer";
      download.ariaLabel = "Download for " + platform;
      download.append("Download", icon(ExternalLink, 15));
      row.append(download);
    } else {
      const status = document.createElement("span");
      status.textContent = "Not yet available";
      row.append(status);
    }
    apps.append(row);
  }
  const hint = document.createElement("p");
  hint.textContent = "You can also use this map in your phone’s browser.";
  apps.append(hint);
  apps.ontoggle = () => {
    if (apps.open) apps.scrollIntoView({ block: "nearest" });
  };
  return apps;
}

export function launch(workspace: ReturnType<typeof openWorkspace>) {
  const trigger = document.createElement("button");
  trigger.className = "plugin-launch";
  const content = document.createElement("section");
  content.className = "library";
  content.ariaLabel = "Plugins";
  const nav = document.createElement("nav");
  nav.className = "destinations";
  nav.ariaLabel = "Workspace";
  trigger.title = trigger.ariaLabel = "Menu";
  trigger.replaceChildren(icon(Menu, 22));
  const tools = document.createElement("section");
  tools.className = "menu-tools";
  tools.ariaLabel = "Map tools";
  const plugins = workspace.registerButton("plugins");
  plugins.trigger.className = "line-trigger";
  plugins.trigger.title = plugins.trigger.ariaLabel = "Plugins";
  const label = document.createElement("span");
  label.textContent = "Plugins";
  plugins.trigger.append(icon(Puzzle), label);
  plugins.trigger.onclick = () =>
    workspace.panel.open(content, plugins.trigger, () => {});
  const manage = toolLink("Plugins", plugins);
  manage.ariaLabel = "Plugins";
  const apps = mobileApps();
  const panel = document.createElement("section");
  panel.className = "settings-menu";
  panel.ariaLabel = "Menu";
  panel.innerHTML = "<h2>Menu</h2>";
  accountTrigger.append("Account");
  panel.append(workspace.menu, accountTrigger, tools, manage, apps);
  nav.append(trigger);
  workspace.toolbar.prepend(nav);
  let flags: Flags | undefined;
  let choices: Choices | undefined;
  let failed = false;
  const status = document.createElement("p");
  status.ariaLive = "polite";
  let pending = Promise.resolve();
  function save() {
    if (!user || !choices) return;
    const account = user;
    const body = JSON.stringify(choices);
    pending = pending
      .then(async () => {
        if (user !== account) return;
        const response = await fetch("/api/workspace", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "X-Account": account.id,
          },
          body,
          keepalive: true,
        });
        if (!response.ok) throw Error();
        status.textContent = "";
      })
      .catch(() => {
        status.textContent = "Changes not synced. Reconnect and try again.";
      });
  }
  let user: Account | null = null;
  const name = (id: string) =>
    id === "plugins"
      ? "Plugins"
      : (catalog.find((p) => p.id === id)?.name ?? id);
  function render() {
    content.innerHTML = "<h2>Plugins</h2>";
    tools.replaceChildren();
    if (!flags) {
      content.append("Loading map tools…");
      return;
    }
    const access = library(catalog, resources, flags, !!user);
    if (user && !choices) {
      const guest = library(catalog, resources, flags, false);
      workspace.update(guest.active(defaults(catalog, guest.guest).enabled));
      content.append(
        failed
          ? "Workspace unavailable. Reload to retry."
          : "Loading workspace…",
      );
      return;
    }
    const state = choices ?? defaults(catalog, access.guest);
    const required = catalog.filter((p) => p.workspace).map((p) => p.id);
    const active = access.active([...new Set([...required, ...state.enabled])]);
    workspace.update(active);
    const { shown, buttons } = workspace.arrange(
      user ? state.pins : state.pins.toReversed(),
      mapButtonLimit,
    );
    const help = document.createElement("p");
    help.textContent = user
      ? "Show up to two buttons on the map. Other enabled tools stay in the menu."
      : "Sign in to choose your map buttons and enable more tools.";
    content.append(help, status);
    if (user) {
      const headings = document.createElement("div");
      headings.className = "tool-row column-labels";
      headings.innerHTML =
        "<span>Map tool</span><span>Button</span><span>Enabled</span>";
      content.append(headings);
    }
    function control(id: string) {
      return buttonPlacement(id, name, shown, (choice) => {
        state.pins = placeButton(state.pins, shown, buttons, id, choice);
        save();
        render();
        const target = content.isConnected
          ? content
          : buttons.get(id)?.placement;
        target
          ?.querySelector<HTMLSelectElement>(`select[data-tool="${id}"]`)
          ?.focus({ preventScroll: true });
      });
    }
    for (const [id, button] of buttons) {
      if (id === "plugins") continue;
      if (!shown.includes(id)) tools.append(toolLink(name(id), button));
      button.placement.replaceChildren();
      if (user) button.placement.append(name(id) + " button", control(id));
    }
    for (const p of catalog) {
      if (p.workspace && !user?.admin) continue;
      const article = document.createElement("article");
      const row = document.createElement("div");
      row.className = "tool-row";
      const button = buttons.get(p.id);
      if (button) row.append(toolLink(p.name, button));
      else {
        const heading = document.createElement("h3");
        heading.textContent = p.name;
        row.append(heading);
      }
      article.append(row);
      content.append(article);
      const enabled = active.includes(p.id);
      try {
        const plan = enabled
          ? access.disable(p.id, active)
          : access.enable(p.id, active);
        if (p.workspace) row.append("Always on");
        else if (enabled && !button) row.append("Unavailable");
        else if (user) {
          if (button) row.append(control(p.id));
          else {
            const off = document.createElement("span");
            off.textContent = "Off";
            row.append(off);
          }
          const toggle = document.createElement("button");
          toggle.className = "enable-tool";
          toggle.role = "switch";
          toggle.ariaChecked = String(enabled);
          toggle.ariaLabel = p.name + " enabled";
          toggle.onclick = () => {
            if (
              (enabled || plan.length > 1) &&
              !confirm(
                (enabled ? "Disable " : "Enable ") +
                  plan.map(name).join(", ") +
                  "?",
              )
            )
              return;
            state.enabled = enabled
              ? state.enabled.filter((id) => !plan.includes(id))
              : [...new Set([...state.enabled, ...plan])];
            save();
            render();
            content
              .querySelectorAll<HTMLButtonElement>('[role="switch"]')
              .forEach((item) => {
                if (item.ariaLabel === toggle.ariaLabel)
                  item.focus({ preventScroll: true });
              });
          };
          row.append(toggle);
        } else row.append("Enabled");
      } catch (error) {
        if (error instanceof Restricted) {
          const signIn = document.createElement("button");
          signIn.textContent = "Sign in";
          signIn.onclick = () => showAccount(error.message);
          row.append(signIn);
        } else article.append((error as Error).message);
      }
      if (user?.admin)
        article.append(pluginSettings(p, flags, access.guest(p), name));
    }
    if (user) {
      const manager = document.createElement("article");
      const row = document.createElement("div");
      row.className = "tool-row";
      const heading = document.createElement("h3");
      heading.append(icon(Puzzle), "Plugins");
      const status = document.createElement("span");
      status.className = "always-on";
      status.textContent = "Always on";
      row.append(heading, control("plugins"), status);
      manager.append(row);
      content.append(manager);
    }
    if (apps.open && apps.isConnected)
      apps.scrollIntoView({ block: "nearest" });
  }
  trigger.onclick = () => workspace.panel.open(panel, trigger, () => {});
  onAccountChange(async (account) => {
    user = account;
    choices = undefined;
    failed = false;
    if (account) {
      render();
      try {
        const response = await fetch("/api/workspace", {
          headers: { "X-Account": account.id },
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const stored: Choices = await response.json();
        if (user !== account) return;
        const original = JSON.stringify(stored.preferences);
        stored.preferences = workspace.restore(stored.preferences, save);
        choices = stored;
        if (JSON.stringify(stored.preferences) !== original) save();
      } catch {
        failed = true;
      }
    }
    render();
  });
  function refresh(next: Flags) {
    if (JSON.stringify(next) === JSON.stringify(flags)) return;
    flags = next;
    render();
  }
  function watch() {
    const socket = new WebSocket(new URL("/api/plugins", location.href));
    socket.onmessage = (event) => {
      refresh(JSON.parse(event.data));
    };
    socket.onclose = async () => {
      try {
        const response = await fetch("/api/plugins", {
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        });
        if (response.ok) {
          refresh(await response.json());
        }
      } catch {
        /* Retry when connected. */
      }
      setTimeout(watch, 3000);
    };
  }
  watch();
  function openSection() {
    if (location.hash === "#plugins") {
      if (!content.isConnected) plugins.trigger.click();
    } else if (location.hash === "#apps") {
      apps.open = true;
      if (!panel.isConnected) trigger.click();
    }
  }
  window.addEventListener("hashchange", openSection);
  openSection();
}
