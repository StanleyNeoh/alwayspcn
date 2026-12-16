import type { Choices } from "../web/workspace";
import type { DatasetPlugin } from "../web/shell";
import type { ComponentType } from "react";

export function destinations(
  width: number,
  choices: Choices,
  active: string[],
) {
  return width >= 384
    ? choices.pins.filter((id) => active.includes(id)).slice(0, 1)
    : [];
}
export type Position = {
  longitude: number;
  latitude: number;
  accuracy: number | null;
};
export interface Workspace<T> {
  id: string;
  version: string;
  Footer?: ComponentType;
  View: ComponentType<{
    contributions: Map<string, T>;
    panel: string;
    open: (id: string) => void;
    saved: import("../web/saved").Saved;
    preference: (id: string) => Record<string, unknown>;
    update: (id: string, settings: Record<string, unknown>) => void;
    locate?: () => Promise<Position>;
  }>;
}
export type Services = Partial<typeof import("./device").services>;
export type Build<T> = {
  workspace: Workspace<T>;
  plugins: DatasetPlugin<T, Services>[];
};
