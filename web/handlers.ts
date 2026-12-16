import { rainfall } from "./weather/handler";
import { graphHandler } from "./routing/handler";
import { pcnPaths } from "./pcn/handler";

export interface Handler {
  id: string;
  plugin: string;
  dataset?: string;
  get(params: URLSearchParams): Promise<Response>;
  post?(request: Request): Promise<Response>;
}

export const handlers: Handler[] = [pcnPaths, graphHandler, rainfall];
