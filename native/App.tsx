import "react-native-url-polyfill/auto";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Shell } from "./shell";
import { mapping, type Contribution } from "./mapping";
import { planner } from "./planner";
import { pcn } from "../web/pcn";
import { weather } from "../web/weather";
import type { Build } from "./platform";
const build: Build<Contribution> = {
  workspace: mapping,
  plugins: [pcn, planner, weather],
};
export default function App() {
  return (
    <SafeAreaProvider>
      <Shell build={build} />
    </SafeAreaProvider>
  );
}
