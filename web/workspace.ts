import type { Manifest } from "./plugins";
export interface Choices {
  enabled: string[];
  pins: string[];
  preferences: Record<string, Record<string, unknown>>;
}
export function defaults(
  catalog: Manifest[],
  guest: (plugin: Manifest) => boolean,
): Choices {
  const stock = catalog.filter(guest);
  return {
    enabled: stock.map((p) => p.id),
    pins: stock.filter((p) => !p.workspace).map((p) => p.id),
    preferences: {},
  };
}
