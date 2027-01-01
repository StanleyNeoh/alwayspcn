import { ExternalLink, Menu, Puzzle, Smartphone } from "lucide";
import { icon } from "./icons";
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
  const plugins = document.createElement("details");
  const label = document.createElement("summary");
  label.append(icon(Puzzle), "Plugins");
  plugins.append(label, content);
  const apps = mobileApps();
  const panel = document.createElement("section");
  panel.className = "settings-menu";
  panel.ariaLabel = "Menu";
  panel.innerHTML = "<h2>Settings</h2>";
  accountTrigger.append("Account");
  panel.append(workspace.menu, accountTrigger, apps, plugins);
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
  const name = (id: string) => catalog.find((p) => p.id === id)?.name ?? id;
  function render() {
    content.replaceChildren();
    if (!flags) {
      content.append("Connecting to the plugin library…");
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
    const overflow = document.createElement("div");
    overflow.className = "overflow";
    content.append(status, overflow);
    const order = workspace.arrange(
      user ? state.pins : state.pins.toReversed(),
      2,
      overflow,
    );
    if (user) {
      const pinned = order.filter((id) => state.pins.includes(id));
      const controls = document.createElement("div");
      function button(label: string, action: () => void) {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = () => {
          action();
          save();
          render();
        };
        controls.append(b);
      }
      for (const [index, id] of pinned.entries()) {
        button(
          "Unpin " + name(id),
          () => (state.pins = state.pins.filter((key) => key !== id)),
        );
        if (index > 0)
          button("Move " + name(id) + " up", () => {
            const i = state.pins.indexOf(id),
              j = state.pins.indexOf(pinned[index - 1]);
            [state.pins[i], state.pins[j]] = [state.pins[j], state.pins[i]];
          });
      }
      for (const id of order)
        if (!pinned.includes(id))
          button("Pin " + name(id), () => state.pins.push(id));
      if (order.length) content.append("Shortcut order", controls);
    }
    for (const p of catalog) {
      const article = document.createElement("article");
      const heading = document.createElement("h3");
      const summary = document.createElement("p");
      heading.textContent = p.name;
      summary.textContent = [
        p.audience === "account"
          ? "Accounts only"
          : access.guest(p)
            ? "Guests and accounts"
            : "Sign-in required",
        ...p.platforms,
        ...p.capabilities,
      ].join(" · ");
      const details = document.createElement("details");
      details.innerHTML = "<summary>Dependencies</summary>";
      for (const [label, values] of [
        ["Extends", p.extends.map(name)],
        [
          "Required plugins",
          p.required.map((r) => name(r.id) + " " + r.version),
        ],
        ["Optional plugins", p.optional.map(name)],
        ["Required data", p.datasets],
        ["Optional data", p.optionalData],
        ["Permissions", p.permissions],
      ] as const) {
        const line = document.createElement("p");
        line.textContent = label + " · " + (values.join(", ") || "None");
        details.append(line);
      }
      article.append(heading);
      if (user?.admin) article.append(summary, details);
      const enabled = active.includes(p.id);
      const button = document.createElement("button");
      try {
        const plan = enabled
          ? access.disable(p.id, active)
          : access.enable(p.id, active);
        if (p.workspace || (!user && enabled)) article.append("Enabled");
        else {
          button.textContent = enabled ? "Disable" : "Enable";
          button.ariaLabel = button.textContent + " " + p.name;
          button.onclick = () => {
            if (
              !confirm(
                button.textContent + " " + plan.map(name).join(", ") + "?",
              )
            )
              return;
            state.enabled = enabled
              ? state.enabled.filter((id) => !plan.includes(id))
              : [...new Set([...state.enabled, ...plan])];
            save();
            render();
          };
          article.append(button);
        }
      } catch (error) {
        if (error instanceof Restricted) {
          button.textContent = "Sign in";
          button.onclick = () => showAccount(error.message);
          article.append(button);
        } else article.append((error as Error).message);
      }
      if (user?.admin && !p.workspace) {
        for (const key of ["available", "guest"] as const) {
          const label = document.createElement("label");
          const input = document.createElement("input");
          input.type = "checkbox";
          input.checked =
            key === "available"
              ? flags[p.id]?.available !== false
              : access.guest(p);
          input.disabled =
            key === "guest" && (!!p.mandatoryGuest || p.audience === "account");
          input.onchange = async () => {
            input.disabled = true;
            try {
              const response = await fetch("/api/plugins", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: p.id, [key]: input.checked }),
              });
              if (!response.ok) throw Error();
            } catch {
              input.checked = !input.checked;
              label.append(" Update failed. Try again.");
            } finally {
              input.disabled = false;
            }
          };
          label.append(
            input,
            key === "available" ? " Available globally" : " Guest default",
          );
          article.append(label);
        }
      }
      content.append(article);
    }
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
    const section =
      location.hash === "#apps"
        ? apps
        : location.hash === "#plugins"
          ? plugins
          : undefined;
    if (!section) return;
    section.open = true;
    if (!panel.isConnected) trigger.click();
  }
  window.addEventListener("hashchange", openSection);
  openSection();
}
