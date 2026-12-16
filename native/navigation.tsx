import { useEffect, useRef, useState } from "react";
import { AppState, Alert, Text } from "react-native";
import type { Services } from "./platform";
import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { guidance } from "../web/routing/guidance";
import { recovery } from "../web/routing/recovery";
import type { Progress, Route } from "../web/routing/progress";
import { solve, type Request } from "../web/routing/solve";
import { decodeGraph, type Graph } from "../web/routing/graph";
import type { Read } from "../web/routing/load";
import type { Sketch } from "../web/mapping/contract";
import { tracking, type Observation } from "./tracking";
import { Action, Row } from "./ui";

const labels = {
  waiting: "Waiting for GPS…",
  lost: "GPS unavailable. Guidance paused.",
  denied:
    "Location permission denied. End navigation and retry after enabling location.",
  uncertain: "Position or heading uncertain. Guidance paused.",
  tracking: "Following route",
  "off-route": "Away from route. Guidance paused.",
  failed: "Reroute failed. Return to the route or plan again.",
  closed: "Path closed. Stop following this route.",
  rerouting: "Recalculating on device…",
};
interface Trip {
  location: NonNullable<Services["location"]>;
  speech?: Services["speech"];
  route: Route;
  request: Request;
  graph: Graph;
  read: Read;
  map: Sketch;
  exit: () => void;
}
export function Navigation({
  location,
  speech,
  route,
  request,
  graph,
  read,
  map,
  exit,
}: Trip) {
  const [status, show] = useState<Progress>({ status: "waiting", metres: 0 });
  const [distance, remaining] = useState(route.metres);
  const [cue, instruct] = useState<string>();
  const [voice, mute] = useState(false);
  const [background, display] = useState(false);
  const [warning, warn] = useState("");
  const controls = useRef<{
    toggle: () => void;
    voice: (enabled: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let active = AppState.currentState === "active",
      allowed = false,
      enabled = false,
      pending = false;
    let speaking = false,
      instruction: string | undefined;
    let current = route;
    let cursor = guidance(route);
    let last = Date.now();
    let unavailable = false;
    const silence = () => void speech?.stop().catch(() => {});
    function say(text: string) {
      silence();
      speech?.speak(text, {
        language: "en-SG",
        onError: () => {
          if (!signal.aborted) Alert.alert("Voice unavailable");
        },
      });
    }
    const live = recovery(
      route,
      request,
      async (input, pinned) => {
        if (!pinned) throw Error("No matching graph");
        return solve(pinned, input);
      },
      (progress, replacement) => {
        if (signal.aborted) return;
        if (replacement) {
          current = replacement;
          cursor = guidance(current);
          map.draw(current.stops, current.geometry);
        }
        if (progress.status === "closed") map.draw([]);
        show(progress);
        remaining(current.metres - progress.metres);
        const next = cursor(progress);
        instruction = next?.instruction;
        instruct(instruction);
        if (!next) silence();
        else if (next.announce && speaking) say(next.instruction);
      },
      graph,
    );
    function observe(value: Observation) {
      if (signal.aborted || !allowed) return;
      unavailable = typeof value === "string";
      if (typeof value !== "string") last = value.time;
      void live.update(value);
    }
    const session = tracking(location.watch, observe, () => {
      enabled = false;
      display(false);
      Alert.alert(
        "Could not start background guidance",
        "Keep the app open for guidance.",
      );
    });
    function denied() {
      if (signal.aborted) return;
      allowed = false;
      enabled = false;
      display(false);
      silence();
      void session.end();
      void live.update("denied");
    }
    function disable() {
      enabled = false;
      display(false);
      observe("lost");
      void session.background(false);
    }
    async function verify() {
      try {
        const permission = await location.getForegroundPermissionsAsync();
        if (signal.aborted || !allowed) return;
        if (!permission.granted) return denied();
        if (
          enabled &&
          !(await location.getBackgroundPermissionsAsync()).granted &&
          !signal.aborted &&
          enabled
        )
          disable();
      } catch {
        denied();
      }
    }
    async function optIn() {
      if (signal.aborted || !allowed || pending || enabled) return;
      pending = true;
      try {
        const permission = await location.requestBackgroundPermissionsAsync();
        if (signal.aborted || !allowed) return;
        if (!permission.granted) throw Error();
        enabled = true;
        display(true);
        await session.background(true);
      } catch {
        if (!signal.aborted)
          Alert.alert(
            "Background location unavailable",
            "Keep the app open for guidance.",
          );
      } finally {
        pending = false;
      }
    }
    controls.current = {
      voice(value) {
        speaking = value;
        mute(value);
        if (value && instruction) say(instruction);
        else silence();
      },
      toggle() {
        if (enabled) return disable();
        if (!allowed || pending) return;
        Alert.alert(
          "Follow this trip in the background?",
          "Use GPS while locked or in other apps until you end navigation or turn this off. This uses extra battery. Allow all-the-time access in Settings if prompted. Fixes stay on this device.",
          [
            { text: "Cancel" },
            { text: "Continue", onPress: () => void optIn() },
          ],
        );
      },
    };
    let checking = false;
    async function check() {
      if (checking || (!active && !enabled)) return;
      checking = true;
      const fetchController = new AbortController();
      const cancel = () => fetchController.abort();
      signal.addEventListener("abort", cancel);
      const timeout = setTimeout(cancel, 10000);
      try {
        const response = await read(
          new URLSearchParams(),
          fetchController.signal,
        );
        if (!response.ok) throw Error();
        const publication = await decodeGraph(await response.text(), (s) =>
          digestStringAsync(CryptoDigestAlgorithm.SHA256, s),
        );
        if (signal.aborted) return;
        warn("");
        await live.update(publication);
      } catch {
        if (!signal.aborted)
          warn("Closure updates unavailable. Check connectivity.");
      } finally {
        checking = false;
        clearTimeout(timeout);
        signal.removeEventListener("abort", cancel);
      }
    }
    const events = AppState.addEventListener("change", (state) => {
      active = state === "active";
      if (!active && !enabled) silence();
      if (active) {
        if (Date.now() - last > 15000) observe("lost");
        if (allowed) void verify();
        void check();
      }
      if (allowed) void session.active(active);
    });
    const timer = setInterval(() => {
      if (allowed && !unavailable && Date.now() - last > 15000) observe("lost");
    }, 1000);
    const poll = setInterval(() => {
      if (allowed && (active || enabled)) void verify();
      void check();
    }, 15000);
    void check();
    void location
      .requestForegroundPermissionsAsync()
      .then((permission) => {
        if (signal.aborted) return;
        if (!permission.granted) return denied();
        allowed = true;
        void session.active(active);
      })
      .catch(denied);
    return () => {
      controller.abort();
      controls.current = null;
      clearInterval(timer);
      clearInterval(poll);
      events.remove();
      silence();
      void session.end();
    };
  }, [route, request, graph, read, map, location, speech]);

  return (
    <>
      <Row>
        <Action selected run={exit}>
          End navigation
        </Action>
        {speech && (
          <Action selected={voice} run={() => controls.current?.voice(!voice)}>
            {voice ? "Mute voice" : "Enable voice"}
          </Action>
        )}
        {status.fix && (
          <Action run={() => map.fit([status.fix!.point])}>Recenter</Action>
        )}
      </Row>
      <Text accessibilityLiveRegion="polite">{labels[status.status]}</Text>
      {cue && (
        <Text accessibilityLiveRegion="polite">
          {cue} · {Math.round(distance)} m remaining
        </Text>
      )}
      {warning && <Text accessibilityLiveRegion="assertive">{warning}</Text>}
      {status.status !== "denied" && (
        <Action selected={background} run={() => controls.current?.toggle()}>
          {background
            ? "Turn off background guidance"
            : "Allow background guidance"}
        </Action>
      )}
      <Text>Field trial only. Closing this panel ends navigation.</Text>
    </>
  );
}
