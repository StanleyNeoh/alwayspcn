import type { DatasetPlugin } from "../web/shell";
import type { ComponentType } from "react";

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
