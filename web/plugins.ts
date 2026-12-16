export interface Manifest {
  id: string;
  name: string;
  version: string;
  platforms: string[];
  audience: "everyone" | "account";
  extends: string[];
  capabilities: string[];
  permissions: string[];
  required: { id: string; version: string }[];
  optional: string[];
  datasets: string[];
  optionalData: string[];
  guest: boolean;
  mandatoryGuest?: boolean;
  workspace?: boolean;
}
export type Flags = Record<string, { guest?: boolean; available?: boolean }>;
export interface Resource {
  id: string;
  audience: "everyone" | "account";
}

export function library(
  plugins: Manifest[],
  resources: Resource[],
  flags: Flags,
  signedIn: boolean,
  platform = "web",
) {
  function guest(item: Manifest) {
    return flags[item.id]?.guest ?? item.guest;
  }
  function data(id: string) {
    return resources.some(
      (r) => r.id === id && (r.audience === "everyone" || signedIn),
    );
  }
  function enable(id: string, active: string[]) {
    const plan = new Set<string>();
    const path = new Set<string>();
    function visit(id: string, version?: string) {
      const item = plugins.find((p) => p.id === id);
      if (!item) throw Error("Missing plugin " + id);
      if (version && item.version !== version)
        throw Error("Requires " + item.name + " " + version);
      if (!item.platforms.includes(platform))
        throw Error(item.name + " is unavailable on " + platform);
      if (flags[id]?.available === false)
        throw Error(item.name + " is suspended");
      if (!signedIn && (!guest(item) || item.audience === "account"))
        throw new Restricted("Sign in to use " + item.name);
      if (path.has(id)) throw Error("Dependency cycle involving " + item.name);
      if (plan.has(id)) return;
      path.add(id);
      for (const dataset of item.datasets)
        if (!data(dataset)) throw Error("Unavailable dataset · " + dataset);
      for (const dependency of item.required)
        visit(dependency.id, dependency.version);
      path.delete(id);
      plan.add(id);
    }
    visit(id);
    return [...plan].filter((item) => !active.includes(item));
  }
  function disable(id: string, active: string[]) {
    return active.filter((other) => enable(other, []).includes(id));
  }
  function active(choices: string[]) {
    return choices.filter((id) => {
      try {
        return enable(id, choices).length === 0;
      } catch {
        return false;
      }
    });
  }
  return { enable, disable, active, guest, data };
}
export class Restricted extends Error {}

export function authorizedServices<T extends object>(
  manifest: Manifest,
  services: T,
): Partial<T> {
  const granted: Partial<T> = {};
  for (const key of Object.keys(services) as (keyof T & string)[])
    if (manifest.permissions.includes(key)) granted[key] = services[key];
  return granted;
}
