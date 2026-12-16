import {
  MAX_STOPS,
  pickTip,
  snapTip,
  stopName,
  coordinates,
  snappedStops,
} from "../web/routing/stops";
import {
  connectedExamples,
  trialInfo,
  trialTip,
} from "../web/routing/connected";
import { registerTrips, placeAction, type Trip } from "../web/routing/restore";
import { useEffect, useMemo, useState } from "react";
import { Alert, Text, Linking } from "react-native";
import { digestStringAsync, CryptoDigestAlgorithm } from "expo-crypto";
import type { DatasetPlugin } from "../web/shell";
import type { Point } from "../web/mapping/contract";
import { Navigation } from "./navigation";
import type { Request } from "../web/routing/solve";
import { decodeGraph, type Graph, type Mode } from "../web/routing/graph";
import { Action, Row } from "./ui";
import { routing, type Publication } from "./routing";
import { cache } from "./cache";
import Slider from "@react-native-community/slider";
import { coverage } from "../web/routing/coverage";

import type { Tool } from "./contract";
import * as Store from "expo-secure-store";
const connected = process.env.EXPO_PUBLIC_GRAPH;
const singapore = process.env.EXPO_PUBLIC_AREA === "singapore";
const examples = connectedExamples(connected);
const site = process.env.EXPO_PUBLIC_API_URL;
const consentKey = "alwayspcn.routing.server",
  pendingKey = "alwayspcn.routing.pending";
const consent = async () => (await Store.getItemAsync(consentKey)) === "yes";
export const planner: DatasetPlugin<Tool, import("./platform").Services> = {
  id: "routing",
  version: "0.1.0",
  dataset: "graph",
  contribute(read, saved, launch, { location, speech }) {
    const calculate = routing(
      read,
      (s) => digestStringAsync(CryptoDigestAlgorithm.SHA256, s),
      consent,
      cache,
      connected,
    );
    let trip: Trip | undefined;
    registerTrips(saved, (weights, route) => {
      trip = route ?? { points: [], mode: "walking", weights, tolerance: "10" };
      launch();
    });
    return {
      name: "Plan route",
      placeAction: singapore
        ? () => "Directions"
        : connected
          ? undefined
          : placeAction,
      Panel({ map, at }) {
        const [points, set] = useState<Point[]>(
          trip?.points ?? (at ? [at] : []),
        );
        const [active, edit] = useState(0);
        const [destinationOnly, prefilled] = useState(!!at);
        const pins =
          points.length >= 2
            ? points
            : destinationOnly
              ? [undefined, points[0]]
              : [points[0], undefined];
        const [mode, travel] = useState<Mode>(trip?.mode ?? "walking");
        const [tolerance, adjust] = useState(trip?.tolerance ?? "10");
        const [profile, prefer] = useState<Trip["weights"]>(
          trip?.weights ?? (singapore ? { pcn: 0, dismount: -1 } : { pcn: 0 }),
        );
        const weights = useMemo(() => {
          if (!singapore || mode === "cycling") return profile;
          const walking = { ...profile };
          delete walking.dismount;
          return walking;
        }, [profile, mode]);
        const [routes, show] = useState<Awaited<ReturnType<typeof calculate>>>(
          [],
        );
        const [publication, describe] = useState<Publication>();
        const [journey, navigate] = useState<{
          request: Request;
          graph: Graph;
        }>();
        const [selected, choose] = useState(0);
        const [lit, highlight] = useState<"pcn" | "walkBike">();
        const route =
          routes[selected]?.stops.length === points.length
            ? routes[selected]
            : undefined;
        const planningOnly =
          singapore ||
          publication?.source.id === "singapore" ||
          publication?.source.id === "northeast-shared";
        const details = route ? coverage(route, mode === "cycling") : undefined;
        const [server, remote] = useState(false);
        const [interrupted, recover] = useState(false);
        const [ready, enable] = useState(false);
        const [loading, start] = useState(false);
        const [controller] = useState(() => new AbortController());
        useEffect(() => {
          if (trip?.points.length) map.fit(trip.points);
          void Promise.all([consent(), Store.getItemAsync(pendingKey)])
            .then(([allowed, pending]) => {
              remote(allowed);
              recover(!!pending);
              enable(true);
            })
            .catch(() => enable(true));
          trip = undefined;
          return () => {
            controller.abort();
            map.select(() => {});
            map.draw([]);
          };
        }, [map, controller]);
        useEffect(() => {
          show([]);
          describe(undefined);
          choose(0);
          highlight(undefined);
          map.draw(singapore ? pins : points);
        }, [points, mode, weights, tolerance, map]);
        function add(point: Point) {
          if (singapore) {
            const next = [...pins];
            if (active === -1) next.splice(-1, 0, point);
            else next[active] = point;
            prefilled(!next[0]);
            set(next.filter((p): p is Point => !!p));
            edit(active === 0 ? next.length - 1 : 0);
            return;
          }
          if (points.length >= MAX_STOPS)
            return Alert.alert(`At most ${MAX_STOPS - 2} intermediate stops`);
          set(destinationOnly ? [point, ...points] : [...points, point]);
          prefilled(false);
        }
        useEffect(() => {
          map.select(loading || journey ? () => {} : add);
        }, [loading, points, destinationOnly, map, journey, active]);
        async function changeConsent(allowed: boolean) {
          try {
            await Store.setItemAsync(consentKey, allowed ? "yes" : "no");
            remote(allowed);
          } catch {
            Alert.alert("Unable to update routing preference");
          }
        }
        async function plan() {
          start(true);
          show([]);
          choose(0);
          highlight(undefined);
          describe(undefined);
          map.draw(points);
          try {
            if (!server) await Store.setItemAsync(pendingKey, "1");
            recover(false);
            const results = await calculate(
              {
                origin: points[0],
                destination: points[points.length - 1],
                waypoints: points.slice(1, -1),
                mode,
                weights,
                tolerance: Number(tolerance),
              },
              controller.signal,
              server,
              describe,
            );
            if (!controller.signal.aborted) {
              show(results);
              map.draw(results[0].stops, results[0].geometry);
              map.fit(results[0].geometry);
            }
          } catch (e) {
            if (!controller.signal.aborted) Alert.alert(String(e));
          } finally {
            void Store.deleteItemAsync(pendingKey).catch(() => {});
            start(false);
          }
        }
        async function begin() {
          if (!location) return Alert.alert("Location unavailable");
          if (!route || !publication) return;
          start(true);
          try {
            let graph = publication.graph;
            if (!graph) {
              const response = await read(
                new URLSearchParams(),
                controller.signal,
              );
              if (!response.ok) throw Error();
              graph = await decodeGraph(await response.text(), (s) =>
                digestStringAsync(CryptoDigestAlgorithm.SHA256, s),
              );
            }
            if (graph.version !== route.version) throw Error();
            if (!controller.signal.aborted) {
              map.draw(route.stops, route.geometry);
              navigate({
                graph,
                request: {
                  origin: points[0],
                  destination: points[points.length - 1],
                  waypoints: points.slice(1, -1),
                  mode,
                  weights,
                  tolerance: Number(tolerance),
                },
              });
            }
          } catch {
            if (!controller.signal.aborted)
              Alert.alert(
                "Matching navigation graph unavailable",
                "Reconnect and calculate again.",
              );
          } finally {
            start(false);
          }
        }
        if (journey && route && location)
          return (
            <Navigation
              location={location}
              speech={speech}
              {...journey}
              read={read}
              route={route}
              map={map}
              exit={() => {
                navigate(undefined);
                show([]);
                describe(undefined);
                map.draw(points);
              }}
            />
          );
        if (loading)
          return (
            <Text>
              {server
                ? "Calculating on server…"
                : "Checking graph and calculating on device…"}
            </Text>
          );
        return (
          <>
            {interrupted && (
              <>
                <Text>
                  Local calculation was interrupted. Choose stops again to
                  retry, switch to server or cancel.
                </Text>
                <Action
                  run={() => {
                    recover(false);
                    void Store.deleteItemAsync(pendingKey).catch(() => {});
                  }}
                >
                  Dismiss interruption
                </Action>
              </>
            )}
            {singapore ? (
              <>
                <Text>{pickTip}</Text>
                {pins.map((pin, i) => (
                  <Row key={i}>
                    <Action selected={active === i} run={() => edit(i)}>
                      {i + 1}. {stopName(i, pins.length - 1)}
                      {pin ? " · " + coordinates(pin) : ""}
                    </Action>
                    {i > 0 && i < pins.length - 1 && (
                      <>
                        {i > 1 && (
                          <Action
                            run={() => {
                              const next = [...points];
                              next.splice(i - 1, 0, ...next.splice(i, 1));
                              set(next);
                              edit(i - 1);
                            }}
                          >
                            Move up
                          </Action>
                        )}
                        <Action
                          run={() => {
                            set(points.filter((_, index) => index !== i));
                            edit(0);
                          }}
                        >
                          Remove
                        </Action>
                      </>
                    )}
                  </Row>
                ))}
                <Row>
                  <Action run={() => add(map.center())}>Use map centre</Action>
                  {points.length >= 2 && (
                    <>
                      {points.length < MAX_STOPS && (
                        <Action run={() => edit(-1)} selected={active === -1}>
                          Add waypoint
                        </Action>
                      )}
                      <Action
                        run={() => {
                          set([...points].reverse());
                          edit(0);
                        }}
                      >
                        Swap
                      </Action>
                    </>
                  )}
                  <Action
                    run={() => {
                      set([]);
                      prefilled(false);
                      edit(0);
                    }}
                  >
                    Clear
                  </Action>
                </Row>
                <Text>{snapTip}</Text>
              </>
            ) : (
              <>
                {destinationOnly && (
                  <Text>
                    Destination selected. Tap the map to set your start.
                  </Text>
                )}
                <Text>
                  Tap the map to add stops · {points.length} selected.{" "}
                  {connected
                    ? trialInfo(connected) + " " + trialTip
                    : "Trial sections in the northeast and Lornie are separate. Use Serangoon fork with 50% tolerance to compare both paths."}
                </Text>
                <Row>
                  {examples.map(({ name, points: pair }) => (
                    <Action
                      key={name}
                      run={() => {
                        prefilled(false);
                        set([...pair]);
                        map.fit(pair);
                      }}
                    >
                      {name} example
                    </Action>
                  ))}
                  <Action
                    run={() => {
                      prefilled(false);
                      set([]);
                    }}
                  >
                    Clear
                  </Action>
                  <Action
                    run={() => {
                      prefilled(false);
                      set(points.slice(0, -1));
                    }}
                  >
                    Undo
                  </Action>
                </Row>
                <Action run={() => add(map.center())}>Add map centre</Action>
                {points.map(([x, y], index) => (
                  <Row key={index}>
                    <Text>
                      {index + 1}. {y.toFixed(5)}, {x.toFixed(5)}
                    </Text>
                    {index > 0 && (
                      <Action
                        run={() => {
                          const next = [...points];
                          next.splice(index - 1, 0, ...next.splice(index, 1));
                          set(next);
                        }}
                      >
                        Move up
                      </Action>
                    )}
                    <Action
                      run={() => {
                        prefilled(false);
                        set(points.filter((_, i) => index !== i));
                      }}
                    >
                      Remove
                    </Action>
                  </Row>
                ))}
              </>
            )}
            <Row>
              {(["walking", "cycling"] as const).map((m) => (
                <Action key={m} selected={mode === m} run={() => travel(m)}>
                  {m}
                </Action>
              ))}
            </Row>
            {singapore && mode === "cycling" && (
              <Action
                selected={weights.dismount < 0}
                run={() =>
                  prefer({
                    ...profile,
                    dismount: weights.dismount < 0 ? 0 : -1,
                  })
                }
              >
                Prefer riding
              </Action>
            )}
            <Row>
              {["Avoid PCN", "Neutral", "Prefer PCN"].map((name, i) => (
                <Action
                  key={name}
                  selected={weights.pcn === i - 1}
                  run={() => prefer({ ...profile, pcn: i - 1 })}
                >
                  {name}
                </Action>
              ))}
            </Row>
            <Text>Park connectors · {(weights.pcn ?? 0).toFixed(2)}</Text>
            <Slider
              accessibilityLabel="Park connector preference"
              minimumValue={-1}
              maximumValue={1}
              step={0.01}
              value={weights.pcn ?? 0}
              onSlidingComplete={(value) =>
                prefer({ ...profile, pcn: Math.round(value * 100) / 100 })
              }
            />
            <Row>
              <Text>Alternatives</Text>
              {["0", "10", "20", "50", "100"].map((n) => (
                <Action
                  key={n}
                  selected={tolerance === n}
                  run={() => adjust(n)}
                >
                  {n}%
                </Action>
              ))}
            </Row>
            <Row>
              <Action
                run={() => saved.save("Profile", "My profile", { weights })}
              >
                Save profile
              </Action>
              {ready && (
                <Action
                  run={() =>
                    server
                      ? void changeConsent(false)
                      : Alert.alert(
                          "Use server routing?",
                          "Send stops, travel mode and weights for each calculation until disabled. This affects all users of this device.",
                          [
                            { text: "Cancel" },
                            {
                              text: "Allow",
                              onPress: () => void changeConsent(true),
                            },
                          ],
                        )
                  }
                >
                  {server ? "Revoke server permission" : "Use server instead"}
                </Action>
              )}
            </Row>
            {ready && points.length >= 2 && (
              <Row>
                <Action selected run={plan}>
                  {server ? "Calculate on server" : "Calculate route"}
                </Action>
                <Action
                  run={() =>
                    saved.save("Route", "My route", {
                      points,
                      mode,
                      tolerance,
                      weights,
                    })
                  }
                >
                  Save route
                </Action>
              </Row>
            )}
            {routes.map((route, i) => (
              <Action
                key={i}
                selected={i === selected}
                run={() => {
                  choose(i);
                  highlight(undefined);
                  map.draw(route.stops, route.geometry);
                }}
              >
                {Math.round(route.metres)} m · {route.minutes} min · Score{" "}
                {route.score.toFixed(1)}
              </Action>
            ))}
            {route && details && (
              <>
                {!planningOnly && (
                  <>
                    <Action selected run={begin}>
                      Start navigation · field trial
                    </Action>
                    <Text>
                      Reroutes use the local graph. Live positions stay on
                      device.
                    </Text>
                  </>
                )}
                {singapore &&
                  snappedStops(points, route.stops).map((line, i) => (
                    <Text key={i}>{line}</Text>
                  ))}
                <Text>{details.description}</Text>
                {route.omitted.map((key) => (
                  <Text key={key}>
                    {key} preference skipped until data returns.
                  </Text>
                ))}
                {!!details.instruction && <Text>{details.instruction}</Text>}
                {(["pcn", "walkBike"] as const).map((key) => {
                  const sections =
                    key === "pcn" ? details.highlights : details.walkBike;
                  if (!sections?.length) return null;
                  return (
                    <Action
                      key={key}
                      selected={lit === key}
                      run={() => {
                        highlight(lit === key ? undefined : key);
                        map.draw(
                          route.stops,
                          route.geometry,
                          lit === key ? [] : sections,
                        );
                      }}
                    >
                      {key === "pcn"
                        ? "Highlight PCN"
                        : "Show walk-bike sections"}
                    </Action>
                  );
                })}
                <Text>{route.warning}</Text>
                {publication && (
                  <>
                    <Text>
                      {publication.cached
                        ? "Cached graph · check for changes"
                        : "Graph"}{" "}
                      · {publication.source.accessed}
                    </Text>
                    <Action
                      run={() => Linking.openURL(publication.source.sourceUrl)}
                    >
                      {publication.source.attribution}
                    </Action>
                    <Action
                      run={() => Linking.openURL(publication.source.licenceUrl)}
                    >
                      {publication.source.licence}
                    </Action>
                    {planningOnly && site && (
                      <Action
                        run={() =>
                          Linking.openURL(
                            site.replace(/\/?$/, "/") +
                              "api/graph?version=" +
                              route.version,
                          )
                        }
                      >
                        Download routing graph
                      </Action>
                    )}
                  </>
                )}
              </>
            )}
          </>
        );
      },
    };
  },
};
