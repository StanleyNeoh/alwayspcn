export interface SavedItem {
  id: string;
  plugin: string;
  name: string;
  kind: string;
  value: object;
}

import type { Panel } from "./panel";

type Restore = (value: object) => void;
export interface Saved {
  register(kind: string, restore: Restore): void;
  save(kind: string, name: string, value: object): void;
}

export function savedObjects(panel: Panel) {
  const handlers = new Map<string, Map<string, Restore>>();
  let account: string | undefined;
  let signIn = () => {};
  let current: HTMLElement | undefined;
  function scope(plugin: string): Saved {
    const kinds = new Map<string, Restore>();
    handlers.set(plugin, kinds);
    return {
      register(kind, restore) {
        kinds.set(kind, restore);
      },
      save(kind, name, value) {
        if (!account) return signIn();
        void write(
          { plugin, kind, name, value, id: crypto.randomUUID() },
          "Save",
        );
      },
    };
  }
  async function write(item: SavedItem, action: string) {
    if (!account) return;
    const name = prompt(
      action + " " + item.kind.toLowerCase(),
      item.name,
    )?.trim();
    if (!name) return;
    if (name.length > 120) return alert("Choose a name up to 120 characters.");
    try {
      const response = await fetch("./api/saved", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Account": account },
        body: JSON.stringify({ ...item, name }),
      });
      if (!response.ok) throw Error();
      if (current) void load(current);
    } catch {
      alert("Could not save. Check your connection and try again.");
    }
  }
  function button(label: string, action: () => void) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = action;
    return b;
  }
  let revision = 0;
  async function load(content: HTMLElement) {
    const version = ++revision;
    content.innerHTML = "<h2>Saved</h2><p>Loading…</p>";
    const status = content.querySelector("p")!;
    if (!account) return;
    try {
      const response = await fetch("./api/saved", {
        headers: { "X-Account": account },
        cache: "no-store",
      });
      if (!response.ok) throw Error();
      const items: SavedItem[] = await response.json();
      if (version !== revision || current !== content) return;
      status.textContent = "Nothing saved for enabled plugins yet.";
      for (const item of items) {
        const restore = handlers.get(item.plugin)?.get(item.kind);
        if (!restore) continue;
        status.remove();
        const row = document.createElement("article");
        const kind = document.createElement("p");
        kind.textContent = item.kind;
        row.append(
          kind,
          button(item.name, () => {
            try {
              restore(item.value);
            } catch {
              alert("This item could not be opened.");
            }
          }),
          button("Rename", () => write(item, "Rename")),
          button("Duplicate", () =>
            write({ ...item, id: crypto.randomUUID() }, "Duplicate"),
          ),
        );
        content.append(row);
      }
    } catch {
      status.textContent = "Saved items unavailable. Reopen Saved to retry.";
    }
  }
  return {
    scope,
    remove(plugin: string) {
      handlers.delete(plugin);
    },
    configure(user: string | undefined, login: () => void) {
      account = user;
      signIn = login;
      if (current) void load(current);
    },
    open(trigger: HTMLElement) {
      if (!account) return signIn();
      const content = document.createElement("section");
      content.ariaLabel = "Saved";
      content.className = "library saved";
      panel.open(content, trigger, () => {
        current = undefined;
        content.replaceChildren();
      });
      current = content;
      void load(content);
    },
  };
}
