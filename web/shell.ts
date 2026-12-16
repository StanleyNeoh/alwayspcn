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
  contributions: readonly T[];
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
  const platform: Platform<T> = {
    contributions: contributions.flatMap((plugin) => {
      try {
        return [activate(plugin)];
      } catch {
        console.warn("Dataset plugin unavailable", plugin.id);
        return [];
      }
    }),
    panel: createPanel(root),
  };
  if (workspace.permissions.includes("location") && navigator.geolocation) {
    platform.locate = locate;
  }
  surface.replaceChildren(root);
  const unmount = workspace.mount(root, platform);
  return () => {
    platform.panel.close();
    unmount();
    root.remove();
  };
}
