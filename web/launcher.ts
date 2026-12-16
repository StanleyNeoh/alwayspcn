import { onAccountChange, showAccount } from "./account";
import type { Account } from "./auth";
import type { Panel } from "./panel";
import { library, Restricted, type Flags } from "./plugins";
import { catalog, resources } from "./catalog";
import "./launcher.css";

export function launch(workspace: {
  update(ids: string[]): void;
  panel: Panel;
}) {
  const trigger = document.createElement("button");
  trigger.className = "plugin-launch";
  trigger.textContent = "Plugins";
  const content = document.createElement("section");
  content.className = "library";
  content.ariaLabel = "Plugins";
  document.querySelector("main")!.firstElementChild!.append(trigger);
  let flags: Flags | undefined;
  let choices: string[] | undefined;
  let user: Account | null = null;
  const name = (id: string) => catalog.find((p) => p.id === id)?.name ?? id;
  function render() {
    content.innerHTML = "<h2>Plugins</h2>";
    if (!flags) {
      content.append("Connecting to the plugin library…");
      return;
    }
    const access = library(catalog, resources, flags, !!user);
    const defaults = catalog.filter(access.guest).map((p) => p.id);
    if (user) choices ??= defaults;
    const active = access.active(choices ?? defaults);
    workspace.update(active);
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
      article.append(heading, summary, details);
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
            choices = enabled
              ? choices!.filter((id) => !plan.includes(id))
              : [...new Set([...choices!, ...plan])];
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
              const response = await fetch("./api/plugins", {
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
  trigger.onclick = () => workspace.panel.open(content, trigger, () => {});
  onAccountChange((account) => {
    user = account;
    render();
  });
  function refresh(next: Flags) {
    if (JSON.stringify(next) === JSON.stringify(flags)) return;
    flags = next;
    render();
  }
  function watch() {
    const socket = new WebSocket(new URL("./api/plugins", location.href));
    socket.onmessage = (event) => {
      refresh(JSON.parse(event.data));
    };
    socket.onclose = async () => {
      try {
        const response = await fetch("./api/plugins", {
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
  if (location.hash === "#plugins") trigger.click();
}
