import { connected } from "./config";
import { File, Paths } from "expo-file-system";
import type { Cache } from "./routing";

// Only the reviewed public graph can be cached. Never store the request.
const file = new File(
  Paths.cache,
  connected ? "alwayspcn-osm-v1.json" : "alwayspcn-nparks-v1.json",
);
export const cache: Cache = {
  get() {
    return file.exists ? file.textSync() : undefined;
  },
  put(data) {
    try {
      file.create({ overwrite: true });
      file.write(data);
    } catch {
      /* Storage is optional. */
    }
  },
  clear() {
    if (file.exists) file.delete();
  },
};
