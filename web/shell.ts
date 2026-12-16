import { createPanel, type Panel } from "./panel";
export interface DatasetPlugin<T> {
  id: string;
  version: string;
  dataset: string;
  contribute(
    read: (params: URLSearchParams, signal: AbortSignal) => Promise<Response>,
  ): T;
}

function activate<T>(plugin: DatasetPlugin<T>) {
  return plugin.contribute((params, signal) =>
    fetch("./api/" + encodeURIComponent(plugin.dataset) + "?" + params, {
      signal,
    }),
  );
}

interface Platform<T> {
  subscribe(mount: (plugin: T) => () => void): () => void;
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
  const mounted = new Map<string, () => void>();
  let render: ((plugin: T) => () => void) | undefined;
  function update(enabled: string[]) {
    for (const [key, dispose] of mounted) {
      if (enabled.includes(key)) continue;
      mounted.delete(key);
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
          mounted.set(plugin.id, render(activate(plugin)));
        } catch {
          console.warn("Plugin unavailable", plugin.id);
        }
      }
  }
  const platform: Platform<T> = {
    subscribe(mount) {
      render = mount;
      return () => {
        update([]);
        render = undefined;
      };
    },
    panel: createPanel(root),
  };
  if (workspace.permissions.includes("location") && navigator.geolocation) {
    platform.locate = locate;
  }
  surface.replaceChildren(root);
  const unmount = workspace.mount(root, platform);
  return {
    update,
    panel: platform.panel,
    close() {
      platform.panel.close();
      unmount();
      root.remove();
    },
  };
}
