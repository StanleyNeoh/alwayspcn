import type { Place } from "./landmarks";
import { placeSearch, prepareSearch, type LocalSearch } from "./search";

export type Catalogue = Place[] | "loading";

/** Keep the same search function while plugins load, refresh or go away. */
export function searchCatalogues(center: () => Place["center"]) {
  const sources = new Map<string, Catalogue>();
  const listeners = new Set<() => void>();
  const fallback = placeSearch();
  let lookup = fallback;
  let build: AbortController | undefined;
  const search: LocalSearch = (text) => lookup(text, center());
  search.onChange = (refresh) => {
    listeners.add(refresh);
    return () => listeners.delete(refresh);
  };
  function notify() {
    search.loading = !!build || [...sources.values()].includes("loading");
    listeners.forEach((refresh) => refresh());
  }
  function update(id: string, catalogue?: Catalogue) {
    if (catalogue) sources.set(id, catalogue);
    else sources.delete(id);
    build?.abort();
    build = undefined;
    lookup = fallback;
    const places = [...sources.values()].flatMap((v) =>
      v === "loading" ? [] : v,
    );
    if (places.length) {
      const controller = (build = new AbortController());
      prepareSearch(places, controller.signal).then((index) => {
        if (!index || controller.signal.aborted) return;
        lookup = index;
        build = undefined;
        notify();
      });
    }
    notify();
  }
  return { search, update };
}
