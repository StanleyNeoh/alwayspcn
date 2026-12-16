import { savedObjects, type Saved } from "./saved";
import { createPanel, type Panel } from "./panel";
export interface DatasetPlugin<T> {
  id: string;
  version: string;
  dataset: string;
  permissions?: readonly "location"[];
  contribute(
    read: (
      params: URLSearchParams,
      signal: AbortSignal,
      body?: unknown,
    ) => Promise<Response>,
    saved: Saved,
    launch: () => void,
    location?: Geolocation,
  ): T;
}

function activate<T>(
  plugin: DatasetPlugin<T>,
  saved: Saved,
  launch: () => void,
) {
  return plugin.contribute(
    (params, signal, body) =>
      fetch(
        "./api/" +
          encodeURIComponent(plugin.dataset) +
          (body === undefined ? "?" + params : ""),
        {
          ...(body === undefined
            ? {}
            : {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
                redirect: "error" as const,
              }),
          signal,
        },
      ),
    saved,
    launch,
    plugin.permissions?.includes("location") ? navigator.geolocation : undefined,
  );
}

type Settings = Record<string, unknown>;
export interface Preferences {
  read(): Settings;
  save(value: Settings): void;
  onRestore(callback: (value: Settings) => void): () => void;
}
type Mount<T> = (
  plugin: T,
  trigger: HTMLButtonElement,
  preferences: Preferences,
) => () => void;
interface Platform<T> {
  saved: Saved;
  preferences: Preferences;
  subscribe(mount: Mount<T>): () => void;
  panel: Panel;
  locate?: () => Promise<GeolocationCoordinates>;
}

function locate(): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position.coords),
      reject,
      { timeout: 10000 },
    );
  });
}

export interface WorkspacePlugin<T = never> {
  id: string;
  name: string;
  version: string;
  destination?: string;
  permissions: readonly "location"[];
  mount(surface: HTMLElement, platform: Platform<T>): () => void;
}

export function openWorkspace<T>(
  surface: HTMLElement,
  plugins: WorkspacePlugin<T>[],
  id: string,
  contributions: readonly DatasetPlugin<NoInfer<T>>[] = [],
) {
  const workspace = plugins.find((plugin) => plugin.id === id);
  if (!workspace) throw new Error(`Unknown workspace: ${id}`);
  const root = document.createElement("div");
  const shortcuts = document.createElement("nav");
  shortcuts.className = "shortcuts";
  shortcuts.ariaLabel = "Shortcuts";
  const mounted = new Map<string, () => void>();
  let render: Mount<T> | undefined;
  const buttons = new Map<string, HTMLButtonElement>();
  const listeners = new Map<string, (value: Settings) => void>();
  let settings: Record<string, Settings> = {};
  let save = () => {};
  function preferences(key: string): Preferences {
    return {
      read: () => settings[key] ?? {},
      save(value) {
        settings[key] = { ...settings[key], ...value };
        save();
      },
      onRestore(callback) {
        listeners.set(key, callback);
        return () => listeners.delete(key);
      },
    };
  }
  function update(enabled: string[]) {
    for (const [key, dispose] of mounted) {
      if (enabled.includes(key)) continue;
      mounted.delete(key);
      saved.remove(key);
      buttons.get(key)?.remove();
      buttons.delete(key);
      listeners.delete(key);
      try {
        dispose();
      } catch {
        console.warn("Plugin cleanup failed", key);
      }
    }
    if (render)
      for (const plugin of contributions) {
        if (!enabled.includes(plugin.id) || mounted.has(plugin.id)) continue;
        try {
          const trigger = document.createElement("button");
          mounted.set(
            plugin.id,
            render(
              activate(plugin, saved.scope(plugin.id), () => trigger.click()),
              trigger,
              preferences(plugin.id),
            ),
          );
          buttons.set(plugin.id, trigger);
          shortcuts.append(trigger);
        } catch {
          console.warn("Plugin unavailable", plugin.id);
        }
      }
  }
  const panel = createPanel(root);
  const saved = savedObjects(panel);
  const platform: Platform<T> = {
    saved: saved.scope(id),
    preferences: preferences(id),
    subscribe(mount) {
      render = mount;
      return () => {
        update([]);
        render = undefined;
      };
    },
    panel,
  };
  if (workspace.permissions.includes("location") && navigator.geolocation) {
    platform.locate = locate;
  }
  surface.replaceChildren(root);
  const unmount = workspace.mount(root, platform);
  root.append(shortcuts);
  return {
    update,
    saved,
    destination: workspace.destination,
    restore(values: Record<string, Settings>, persist: () => void) {
      settings = { ...settings, ...values };
      save = persist;
      for (const [id, listener] of listeners) listener(settings[id] ?? {});
      return settings;
    },
    arrange(pins: string[], limit: number, overflow: HTMLElement) {
      const ordered = [...new Set([...pins, ...buttons.keys()])].filter((id) =>
        buttons.has(id),
      );
      for (const [index, id] of ordered.entries()) {
        const button = buttons.get(id)!;
        if (index < limit && pins.includes(id)) shortcuts.append(button);
        else overflow.append(button);
      }
      return ordered;
    },
    panel: platform.panel,
    close() {
      platform.panel.close();
      unmount();
      root.remove();
    },
  };
}
