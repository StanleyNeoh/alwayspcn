import { graphHandler } from "./routing/handler";
import { pcnPaths } from "./pcn/handler";

export interface Handler {
  id: string;
  get(params: URLSearchParams): Promise<Response>;
}

export const handlers: Handler[] = [pcnPaths, graphHandler];
