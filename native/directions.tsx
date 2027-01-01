import { site } from "./device";
import {
  defaultPenalties,
  limits,
  multiplier,
  pathLabels,
  pathTypes,
  penaltyKey,
  restorePenalties,
  type Penalties,
} from "../web/routing/penalties";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Keyboard,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Store from "expo-secure-store";
import type { Point, Sketch } from "../web/mapping/contract";
import { suggestionDetail, type Place } from "../web/mapping/landmarks";
import { coverage } from "../web/routing/coverage";
import type { Mode } from "../web/routing/graph";
import {
  coordinates,
  directionsRequest,
  distanceLabel,
  fieldName,
  MAX_STOPS,
  snappedStops,
} from "../web/routing/stops";
import type { routing, Publication } from "./routing";
import type { Position } from "./platform";
import { Action, IconButton, LineSample, Row, SheetScroll } from "./ui";

type Calculate = ReturnType<typeof routing>;
type Stop = { point: Point; label?: string };
type Results = {
  routes: Awaited<ReturnType<Calculate>>;
  publication?: Publication;
  mode: Mode;
};
type Props = {
  map: Sketch;
  at?: Point;
  name?: string;
  locate?: () => Promise<Position>;
  calculate: Calculate;
  consentKey: string;
  pendingKey: string;
};

function PlaceField({
  stop,
  label,
  selected,
  edit,
  select,
  map,
  locate,
}: {
  stop?: Stop;
  label: string;
  selected: boolean;
  edit: () => void;
  select: (stop: Stop) => void;
  map: Sketch;
  locate?: () => Promise<Position>;
}) {
  const [query, search] = useState<string>();
  const [busy, finding] = useState(false);
  const attempt = useRef(0);
  useEffect(() => {
    search(undefined);
    finding(false);
    return () => {
      attempt.current++;
    };
  }, [stop]);
  const results =
    query && selected ? (map.search?.(query) ?? []).slice(0, 6) : [];
  function pick(place: Place) {
    Keyboard.dismiss();
    search(undefined);
    select({ point: place.center, label: place.name });
  }
  async function here() {
    if (!locate || busy) return;
    const id = ++attempt.current;
    finding(true);
    try {
      const position = await locate();
      if (attempt.current === id)
        pick({
          center: [position.longitude, position.latitude],
          name: "My location",
          source: "Device",
        });
    } catch {
      if (attempt.current === id)
        Alert.alert("Location unavailable", "Choose a place or tap the map.");
    } finally {
      if (attempt.current === id) finding(false);
    }
  }
  return (
    <>
      <View style={[styles.field, selected && styles.editing]}>
        <Text onPress={edit} style={styles.label}>
          {label}
        </Text>
        <TextInput
          accessibilityLabel={label}
          value={query ?? stop?.label ?? (stop ? coordinates(stop.point) : "")}
          style={styles.input}
          placeholder="Place or postcode"
          accessibilityHint="Search by place, address, postal code or coordinates, or tap the map."
          placeholderTextColor="#576d66"
          autoCorrect={false}
          returnKeyType="search"
          selectTextOnFocus
          onFocus={edit}
          onBlur={() => search(undefined)}
          onChangeText={(text) => {
            attempt.current++;
            finding(false);
            search(text);
          }}
          onSubmitEditing={() => {
            if (results.length) pick(results[0]);
          }}
        />
        {locate && (
          <IconButton
            name={busy ? "more-horizontal" : "crosshair"}
            label="Use my location"
            run={() => void here()}
          />
        )}
      </View>
      {results.map((place) => (
        <Pressable
          key={place.name + ":" + place.detail + ":" + place.center}
          accessibilityRole="button"
          onPress={() => pick(place)}
          style={styles.match}
        >
          <Text style={styles.name}>{place.name}</Text>
          {!!place.detail && (
            <Text style={styles.sub}>{suggestionDetail(place, results)}</Text>
          )}
        </Pressable>
      ))}
      {query && selected && results.length === 0 ? (
        <Text style={styles.sub}>
          {map.search?.loading
            ? "Loading places…"
            : "No match. Try another place or tap the map."}
        </Text>
      ) : null}
    </>
  );
}

function Penalty({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number;
  onChange: (n: number) => void;
}) {
  const [drag, setDrag] = useState<number>();
  return (
    <View style={styles.scale}>
      <Text style={[styles.name, { width: 108, fontSize: 13 }]}>{name}</Text>
      <Slider
        accessibilityLabel={name}
        accessibilityValue={{ text: multiplier(drag ?? value) }}
        value={value}
        minimumValue={limits.min}
        maximumValue={limits.max}
        step={limits.step}
        style={{ flex: 1, height: 44 }}
        minimumTrackTintColor="#006951"
        thumbTintColor="#006951"
        onValueChange={setDrag}
        onSlidingComplete={(n) => {
          setDrag(undefined);
          onChange(Math.round(n * 100) / 100);
        }}
      />
      <Text
        style={{
          textAlign: "right",
          minWidth: 50,
          fontWeight: "600",
          fontVariant: ["tabular-nums"],
        }}
      >
        {multiplier(drag ?? value)}
      </Text>
    </View>
  );
}

export function Directions({
  map,
  at,
  name,
  locate,
  calculate,
  consentKey,
  pendingKey,
}: Props) {
  const [stops, setStops] = useState<(Stop | undefined)[]>([
    undefined,
    at ? { point: at, label: name } : undefined,
  ]);
  const [active, choose] = useState(0);
  const [mode, travel] = useState<Mode>("cycling");
  const [settings, adjust] = useState(false);
  const scrollTo = useContext(SheetScroll);
  function toggleSettings() {
    Keyboard.dismiss();
    scrollTo(0);
    adjust(!settings);
  }
  const [penalties, setPenalties] = useState<Penalties>(defaultPenalties);
  const edited = useRef(false);
  function updatePenalties(next: Penalties) {
    edited.current = true;
    setPenalties(next);
    void Store.setItemAsync(penaltyKey, JSON.stringify(next)).catch(() => {});
  }
  const [server, remote] = useState<boolean>();
  const [interrupted, recover] = useState(false);
  const [pending, loading] = useState(false);
  const [error, report] = useState("");
  const [result, show] = useState<Results>();
  const [index, focus] = useState(0);
  const [detail, more] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  const points = useMemo(() => stops.map((s) => s?.point), [stops]);
  const request = useMemo(
    () => directionsRequest(points, mode, penalties),
    [points, mode, penalties],
  );
  const selected =
    request &&
    result?.mode === mode &&
    result.routes[index]?.stops.length === stops.length
      ? result.routes[index]
      : undefined;
  const options = useMemo(
    () =>
      result?.routes.map((route) =>
        coverage(route, result.mode === "cycling"),
      ) ?? [],
    [result],
  );
  const info = options[index];

  useEffect(() => {
    let alive = true;
    Promise.all([
      Store.getItemAsync(consentKey),
      Store.getItemAsync(pendingKey),
      Store.getItemAsync(penaltyKey).catch(() => null),
    ])
      .then(([value, pending, stored]) => {
        if (!alive) return;
        if (stored && !edited.current)
          try {
            setPenalties(restorePenalties(JSON.parse(stored)));
          } catch {}
        recover(!!pending);
        remote(value === "yes");
      })
      .catch(() => {
        if (alive) remote(false);
      });
    return () => {
      alive = false;
      controller.current?.abort();
      map.select(() => {});
      map.draw([]);
    };
  }, [map, consentKey, pendingKey]);

  function change(next: (Stop | undefined)[]) {
    Keyboard.dismiss();
    controller.current?.abort();
    setStops(next);
    choose(next.findIndex((s) => !s));
  }
  function set(i: number, stop: Stop) {
    const next = stops.slice();
    next[i] = stop;
    change(next);
  }
  useEffect(() => {
    map.select((p) => {
      if (active >= 0 && !settings) set(active, { point: p });
    });
  }, [map, stops, active, settings]);

  const plan = useCallback(async () => {
    if (!request || server === undefined) return;
    const c = new AbortController();
    controller.current?.abort();
    controller.current = c;
    loading(true);
    report("");
    try {
      if (!server) await Store.setItemAsync(pendingKey, "1");
      if (c.signal.aborted) return;
      let publication: Publication | undefined;
      const routes = await calculate(request, c.signal, server, (p) => {
        publication = p;
      });
      if (c.signal.aborted) return;
      if (!routes.length) throw Error("No route. Choose a different stop.");
      show({ routes, publication, mode: request.mode });
    } catch (error) {
      if (!c.signal.aborted)
        report(error instanceof Error ? error.message : "Route unavailable.");
    } finally {
      if (controller.current === c) {
        if (!server) void Store.deleteItemAsync(pendingKey).catch(() => {});
        if (!c.signal.aborted) loading(false);
      }
    }
  }, [calculate, request, server, pendingKey]);

  useEffect(() => {
    controller.current?.abort();
    report("");
    loading(false);
    show(undefined);
    more(false);
    focus(0);
    map.draw(points);
    // No automatic trip POST, including after permission changes or relaunch.
    if (request && server === false && !interrupted) {
      const timer = setTimeout(() => void plan(), 300);
      return () => clearTimeout(timer);
    }
  }, [plan, request, server, points, map, interrupted]);
  useEffect(() => {
    if (!selected || !info) return;
    map.draw(selected.stops, info.strokes);
    map.fit(selected.geometry);
  }, [selected, map, info]);

  async function permission(allowed: boolean) {
    try {
      await Store.setItemAsync(consentKey, allowed ? "yes" : "no");
      remote(allowed);
    } catch {
      Alert.alert("Could not update routing permission");
    }
  }
  const source = result?.publication?.source;
  return (
    <>
      <Row>
        <Action selected={mode === "cycling"} run={() => travel("cycling")}>
          Cycling
        </Action>
        <Action selected={mode === "walking"} run={() => travel("walking")}>
          Walking
        </Action>
        <IconButton
          label="Route settings"
          name="sliders"
          selected={settings}
          run={toggleSettings}
        />
      </Row>
      {settings ? (
        <>
          <View style={styles.scale}>
            <Text style={styles.name}>Road penalties</Text>
            <Action run={() => updatePenalties(defaultPenalties)}>Reset</Action>
          </View>
          {pathTypes.map((key) => (
            <Penalty
              key={key}
              name={pathLabels[key]}
              value={penalties[key]}
              onChange={(value) =>
                updatePenalties({ ...penalties, [key]: value })
              }
            />
          ))}
          <View style={styles.scale}>
            <Text style={styles.name}>Calculate on server</Text>
            <Switch
              accessibilityLabel="Calculate on server"
              disabled={server === undefined}
              value={!!server}
              onValueChange={(value) => {
                if (!value) void permission(false);
                else
                  Alert.alert(
                    "Use server routing?",
                    "Sends stops and settings only when you tap Calculate. Choice saved on this device.",
                    [
                      { text: "Cancel" },
                      { text: "Allow", onPress: () => void permission(true) },
                    ],
                  );
              }}
            />
          </View>
          <Action selected run={toggleSettings}>
            Done
          </Action>
        </>
      ) : (
        <>
          <View style={styles.itinerary}>
            <View style={{ flex: 1, gap: 8 }}>
              {stops.map((stop, i) => (
                <View key={i}>
                  <PlaceField
                    stop={stop}
                    label={fieldName(i, stops.length - 1)}
                    edit={() => choose(i)}
                    selected={active === i}
                    map={map}
                    select={(next) => set(i, next)}
                    locate={i === 0 ? locate : undefined}
                  />
                  {i > 0 && i < stops.length - 1 && (
                    <Row>
                      {i > 1 && (
                        <IconButton
                          name="arrow-up"
                          label={"Move waypoint " + i + " up"}
                          run={() => {
                            const next = stops.slice();
                            [next[i - 1], next[i]] = [next[i], next[i - 1]];
                            change(next);
                          }}
                        />
                      )}
                      <IconButton
                        name="x"
                        label={"Remove waypoint " + i}
                        run={() => change(stops.filter((_, j) => j !== i))}
                      />
                    </Row>
                  )}
                </View>
              ))}
            </View>
            <IconButton
              name="repeat"
              label="Swap"
              run={() => change(stops.slice().reverse())}
            />
          </View>
          <Row>
            {!!request && stops.length < MAX_STOPS && (
              <Action
                run={() => {
                  const next = stops.slice();
                  next.splice(-1, 0, undefined);
                  change(next);
                }}
              >
                + Add stop
              </Action>
            )}
            {stops.some(Boolean) && (
              <IconButton
                name="rotate-ccw"
                label="Clear"
                run={() => change([undefined, undefined])}
              />
            )}
            {(!!server || !!error) && !!request && !pending && (
              <Action selected run={() => void plan()}>
                {server ? "Calculate on server" : "Retry"}
              </Action>
            )}
          </Row>
        </>
      )}
      {interrupted && (
        <Action
          run={() => {
            recover(false);
            void Store.deleteItemAsync(pendingKey).catch(() => {});
          }}
        >
          Interrupted · Dismiss and retry
        </Action>
      )}
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
      {pending && <Text accessibilityLiveRegion="polite">Finding routes…</Text>}
      {!settings && result && selected && info && (
        <>
          <View
            style={styles.scale}
            onLayout={(event) => scrollTo(event.nativeEvent.layout.y)}
          >
            <Text accessibilityRole="header" style={[styles.name, { flex: 1 }]}>
              {result.routes.length === 1
                ? "Suggested route"
                : "Suggested routes"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Open route settings"
              style={{ minHeight: 44, justifyContent: "center", flexShrink: 1 }}
              onPress={toggleSettings}
            >
              <Text
                style={{
                  color: "#006951",
                  fontWeight: "600",
                  textDecorationLine: "underline",
                }}
              >
                Adjust road penalties
              </Text>
            </Pressable>
          </View>
          <View accessibilityRole="list" accessibilityLabel="Route suggestions">
            {result.routes.map((route, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`Route ${i + 1}, ${route.minutes} min, ${distanceLabel(route.metres)}, ${options[i].label}`}
                accessibilityState={{ selected: i === index }}
                style={[
                  styles.route,
                  i === index && { backgroundColor: "#e0f4ea" },
                ]}
                onPress={() => focus(i)}
              >
                <Text
                  style={[
                    styles.number,
                    i === index && {
                      backgroundColor: "#006951",
                      color: "white",
                    },
                  ]}
                >
                  {i + 1}
                </Text>
                <Text style={[styles.name, { flex: 1 }]}>
                  {route.minutes} min
                </Text>
                <Text style={{ flex: 1 }}>{distanceLabel(route.metres)}</Text>
                <Text
                  style={{
                    color: "#006951",
                    fontWeight: "600",
                    flex: 1.4,
                    textAlign: "right",
                  }}
                >
                  {options[i].label}
                </Text>
                <Text style={{ width: 16, color: "#006951" }}>
                  {i === index ? "✓" : ""}
                </Text>
              </Pressable>
            ))}
          </View>
          <Row>
            {info.strokes.map(({ color, dashed, label }) => (
              <View key={label} style={styles.legendItem}>
                <LineSample color={color} dashed={dashed} />
                <Text style={{ fontWeight: "600", color: "#17332e" }}>
                  {label}
                </Text>
              </View>
            ))}
          </Row>
          <Row>
            <Action run={() => more(!detail)}>Route details</Action>
          </Row>
          <Text style={styles.sub}>
            {result.publication?.cached ? "Offline data. " : ""}Check signs and
            closures before setting out.
          </Text>
          {detail && source && (
            <>
              <Text>{selected.warning}</Text>
              {snappedStops(
                stops.map((s) => s!.point),
                selected.stops,
              ).map((line) => (
                <Text key={line}>{line}</Text>
              ))}
              <Text>{info.description}</Text>
              <Text
                accessibilityRole="link"
                onPress={() => Linking.openURL(source.sourceUrl)}
              >
                {source.attribution} · {source.accessed}
              </Text>
              <Action run={() => Linking.openURL(source.licenceUrl)}>
                {source.licence}
              </Action>
              {!!site && (
                <Action
                  run={() =>
                    Linking.openURL(
                      site +
                        "/api/graph?version=" +
                        encodeURIComponent(selected.version),
                    )
                  }
                >
                  Download graph
                </Action>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  route: {
    minHeight: 46,
    padding: 7,
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderColor: "#dce6e2",
    gap: 7,
  },
  number: {
    backgroundColor: "#f1f5f3",
    color: "#4a645e",
    width: 24,
    lineHeight: 24,
    borderRadius: 12,
    overflow: "hidden",
    textAlign: "center",
    fontWeight: "700",
  },
  legendItem: {
    flexDirection: "row",
    gap: 7,
    marginRight: 8,
    alignItems: "center",
  },
  itinerary: { flexDirection: "row", alignItems: "center", gap: 4 },
  scale: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  match: { minHeight: 46, padding: 8, justifyContent: "center" },
  field: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#dce6e2",
    backgroundColor: "#f2f6f4",
    borderRadius: 13,
    borderCurve: "continuous",
    paddingLeft: 10,
  },
  editing: { borderColor: "#168667", backgroundColor: "white" },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#006951",
    minWidth: 44,
    lineHeight: 44,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: "500",
    color: "#17332e",
    minHeight: 48,
    paddingHorizontal: 3,
  },
  name: { fontSize: 15, fontWeight: "600", color: "#17332e" },
  sub: { fontSize: 12, color: "#4a645e" },
});
