interface Platform {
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

export interface WorkspacePlugin {
  id: string;
  name: string;
  version: string;
  permissions: readonly "location"[];
  mount(surface: HTMLElement, platform: Platform): () => void;
}

export function openWorkspace(
  surface: HTMLElement,
  plugins: WorkspacePlugin[],
  id: string,
) {
  const workspace = plugins.find((plugin) => plugin.id === id);
  if (!workspace) throw new Error(`Unknown workspace: ${id}`);
  const platform: Platform = {};
  if (workspace.permissions.includes("location") && navigator.geolocation) {
    platform.locate = locate;
  }
  const root = document.createElement("div");
  surface.replaceChildren(root);
  const unmount = workspace.mount(root, platform);
  return () => {
    unmount();
    root.remove();
  };
}
