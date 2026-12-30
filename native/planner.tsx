import { Directions } from "./directions";
import { digestStringAsync, CryptoDigestAlgorithm } from "expo-crypto";
import type { DatasetPlugin } from "../web/shell";
import { routing } from "./routing";
import { cache } from "./cache";
import type { Tool } from "./contract";
import * as Store from "expo-secure-store";
const consentKey = "alwayspcn.routing.server",
  pendingKey = "alwayspcn.routing.pending";
const consent = async () => (await Store.getItemAsync(consentKey)) === "yes";
export const planner: DatasetPlugin<Tool, import("./platform").Services> = {
  id: "routing",
  version: "0.1.0",
  dataset: "graph",
  contribute(read, { location }) {
    const calculate = routing(
      read,
      (s) => digestStringAsync(CryptoDigestAlgorithm.SHA256, s),
      consent,
      cache,
    );
    return {
      name: "Plan route",
      placeAction: () => "Directions",
      Panel: (props) => (
        <Directions
          {...props}
          calculate={calculate}
          locate={location?.locate}
          consentKey={consentKey}
          pendingKey={pendingKey}
        />
      ),
    };
  },
};
