import { useState, useRef, useMemo, useEffect } from "react";
import { Alert, Text, TextInput, View, Linking, Share } from "react-native";
import {
  MapView,
  Camera,
  type CameraRef,
  ShapeSource,
  LineLayer,
  CircleLayer,
} from "@maplibre/maplibre-react-native";
import { streets } from "../web/mapping/styles";
import { landmarks, type Place } from "../web/mapping/landmarks";
import type {
  Sketch,
  Point,
  LinePlugin,
  PointLayer,
  Publication,
} from "../web/mapping/contract";
import type { Workspace } from "./platform";
import { mapLink, placeActions, type Contribution } from "./contract";
import { Action, Row, Sheet } from "./ui";
export type { Contribution } from "./contract";
const style = streets(),
  dark = streets(true);
const singapore: Point = [103.82, 1.35];
const initial = { centerCoordinate: singapore, zoomLevel: 10.6 };

function Lines({
  plugin,
  bounds,
  info,
  settings,
}: {
  settings: Record<string, unknown>;
  plugin: LinePlugin;
  bounds: number[];
  info: (p?: Publication) => void;
}) {
  const [data, update] = useState<Publication>();
  useEffect(() => {
    const c = new AbortController();
    plugin
      .load(bounds, c.signal)
      .then((p) => {
        if (!c.signal.aborted) {
          update(p ?? undefined);
          info(p ?? undefined);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) {
          update(undefined);
          info(undefined);
        }
      });
    return () => c.abort();
  }, [plugin, bounds, info]);
  if (!data) return null;
  const groups = data.groups ?? [];
  const enabled = settings.groups as Record<string, boolean> | undefined;
  const opacity =
    typeof settings.opacity === "number" ? settings.opacity / 100 : 1;
  const shape = {
    ...data.data,
    features: data.data.features
      .filter(
        (f) =>
          enabled?.[f.properties?.source || ""] ??
          (!f.properties?.source ||
            groups.some((g) => g.id === f.properties?.source && g.visible)),
      )
      .map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          color:
            groups.find((g) => g.id === f.properties?.source)?.color ??
            plugin.color,
        },
      })),
  };
  return (
    <ShapeSource
      id={plugin.id}
      shape={shape}
      onPress={(e) => {
        const p = e.features[0]?.properties;
        if (!p) return;
        const detail = plugin.describe(p);
        Alert.alert(detail.title, detail.detail);
      }}
    >
      <LineLayer
        key={settings.order === "below" ? "below" : "above"}
        belowLayerID={settings.order === "below" ? "roads" : undefined}
        id={plugin.id + "-lines"}
        style={{
          lineColor: ["get", "color"],
          lineWidth: 4,
          lineOpacity: opacity,
        }}
      />
    </ShapeSource>
  );
}
function Rain({ plugin }: { plugin: PointLayer }) {
  const [data, update] =
    useState<Awaited<ReturnType<PointLayer["snapshot"]>>>();
  useEffect(() => {
    const c = new AbortController();
    plugin
      .snapshot(c.signal)
      .then((d) => {
        if (!c.signal.aborted) {
          update(d);
          Alert.alert(d.source, d.summary);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) Alert.alert("Snapshot unavailable");
      });
    return () => c.abort();
  }, [plugin]);
  return data ? (
    <ShapeSource
      id={plugin.id}
      shape={{
        type: "FeatureCollection",
        features: data.points.map((p) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: p.at },
          properties: p,
        })),
      }}
      onPress={(e) =>
        Alert.alert(e.features[0].properties?.label, data.summary)
      }
    >
      <CircleLayer
        id={plugin.id + "-points"}
        style={{ circleColor: ["get", "color"], circleRadius: 8 }}
      />
    </ShapeSource>
  ) : null;
}
export const mapping: Workspace<Contribution> = {
  id: "mapping",
  version: "0.1.0",
  Footer() {
    return (
      <View style={{ alignItems: "center" }}>
        <Text style={{ fontSize: 12, color: "#175b44" }}>
          <Text
            accessibilityRole="link"
            onPress={() =>
              Linking.openURL("https://www.openstreetmap.org/copyright")
            }
          >
            © OpenStreetMap contributors
          </Text>
          {" · "}
          <Text
            accessibilityRole="link"
            onPress={() => Linking.openURL("https://openfreemap.org/")}
          >
            OpenFreeMap
          </Text>
          {" · "}
          <Text
            accessibilityRole="link"
            onPress={() => Linking.openURL("https://openmaptiles.org/")}
          >
            © OpenMapTiles
          </Text>
        </Text>
      </View>
    );
  },
  View({ contributions, panel, open, locate, saved, preference, update }) {
    const camera = useRef<CameraRef>(null);
    const center = useRef(singapore);
    const select = useRef<(p: Point) => void>(() => {});
    const [bounds, clip] = useState([103.5, 1.1, 104.15, 1.55]);
    const [hidden, toggle] = useState<Record<string, boolean>>({});
    const [info, publish] = useState<Publication>();
    const [place, choose] = useState<Place>();
    const [destination, prefill] = useState<Point>();

    const zoom = useRef(initial.zoomLevel);
    const site = process.env.EXPO_PUBLIC_API_URL;
    function share(point: Point) {
      if (!site) return;
      void Share.share({ message: mapLink(site, point, zoom.current) }).catch(
        () => Alert.alert("Sharing unavailable"),
      );
    }
    const [query, search] = useState("");
    const [drawing, draw] = useState<{
      points: Point[];
      line?: Point[];
      highlights?: Point[][];
    }>({
      points: [],
    });
    const map = useMemo<Sketch>(
      () => ({
        center: () => center.current,
        select(fn) {
          select.current = fn;
        },
        draw(points, line, highlights) {
          draw({
            points: points.filter((p): p is Point => !!p),
            line,
            highlights,
          });
        },
        fit(points) {
          const xs = points.map((p) => p[0]),
            ys = points.map((p) => p[1]);
          camera.current?.fitBounds(
            [Math.max(...xs), Math.max(...ys)],
            [Math.min(...xs), Math.min(...ys)],
            [90, 40, 320, 40],
            400,
          );
        },
      }),
      [],
    );
    const current = contributions.get(panel);
    const layers = [...contributions].filter(([, c]) => !("Panel" in c));
    const visible = (id: string, p: Contribution) =>
      "snapshot" in p ? hidden[id] === false : preference(id).visible !== false;
    const night = preference("mapping").style === "dark";
    useEffect(() => {
      if (panel !== "Search") choose(undefined);
      if (!current || !("Panel" in current)) prefill(undefined);
    }, [panel, current]);
    useEffect(() => {
      saved.register("Place", (value) => {
        const p = value as Place;
        if (
          typeof p.name !== "string" ||
          typeof p.source !== "string" ||
          !Array.isArray(p.center) ||
          p.center.length !== 2 ||
          !p.center.every(Number.isFinite)
        )
          throw Error();
        choose(p);
        move(p.center);
        open("Search");
      });
    }, [saved, open]);
    const close = () => open("");
    function move(point: Point) {
      camera.current?.setCamera({
        centerCoordinate: point,
        zoomLevel: 15,
        animationDuration: 400,
      });
    }
    return (
      <>
        <MapView
          style={{ flex: 1 }}
          mapStyle={night ? dark : style}
          onDidFailLoadingMap={() => Alert.alert("Basemap unavailable")}
          onRegionDidChange={(e) => {
            const [a, b] = e.properties.visibleBounds;
            clip([
              Math.min(a[0], b[0]),
              Math.min(a[1], b[1]),
              Math.max(a[0], b[0]),
              Math.max(a[1], b[1]),
            ]);
            zoom.current = e.properties.zoomLevel;
            center.current = e.geometry.coordinates as Point;
          }}
          onPress={(e) => {
            if (e.geometry.type === "Point")
              select.current(e.geometry.coordinates as Point);
          }}
        >
          <Camera ref={camera} defaultSettings={initial} />
          {layers.map(
            ([id, c]) =>
              visible(id, c) &&
              ("load" in c ? (
                <Lines
                  key={id}
                  plugin={c}
                  bounds={bounds}
                  info={publish}
                  settings={preference(id)}
                />
              ) : "snapshot" in c ? (
                <Rain key={id} plugin={c} />
              ) : null),
          )}
          {place && panel === "Search" && (
            <ShapeSource
              id="place"
              shape={{ type: "Point", coordinates: place.center }}
            >
              <CircleLayer
                id="spot"
                style={{
                  circleRadius: 9,
                  circleColor: "#18503e",
                  circleStrokeWidth: 3,
                  circleStrokeColor: "white",
                }}
              />
            </ShapeSource>
          )}
          {!!drawing.line && (
            <ShapeSource
              id="sketch"
              shape={{ type: "LineString", coordinates: drawing.line }}
            >
              <LineLayer
                id="path"
                style={{ lineColor: "#363fd3", lineWidth: 6 }}
              />
            </ShapeSource>
          )}
          {!!drawing.highlights?.length && (
            <ShapeSource
              id="highlights"
              shape={{
                type: "MultiLineString",
                coordinates: drawing.highlights,
              }}
            >
              <LineLayer
                id="emphasis"
                style={{ lineColor: "#fadd40", lineWidth: 4 }}
              />
            </ShapeSource>
          )}
          {drawing.points.length > 0 && (
            <ShapeSource
              id="stops"
              shape={{ type: "MultiPoint", coordinates: drawing.points }}
            >
              <CircleLayer
                id="pins"
                style={{
                  circleRadius: 7,
                  circleColor: "#103baa",
                  circleStrokeWidth: 2,
                  circleStrokeColor: "white",
                }}
              />
            </ShapeSource>
          )}
        </MapView>
        <View style={{ position: "absolute", left: 8, top: 8, right: 104 }}>
          <Row>
            <Action run={() => open("Search")}>Search</Action>
            <Action run={() => open("Layers")}>Layers</Action>
            {!!locate && (
              <Action
                run={() =>
                  void locate()
                    .then((c) => move([c.longitude, c.latitude]))
                    .catch((e) => Alert.alert(String(e)))
                }
              >
                Locate
              </Action>
            )}
            {[...contributions].map(
              ([id, c]) =>
                "Panel" in c && (
                  <Action selected key={id} run={() => open(id)}>
                    {c.name}
                  </Action>
                ),
            )}
          </Row>
        </View>
        {panel === "Search" && (
          <Sheet close={close}>
            {place ? (
              <>
                <Text>
                  {place.name} · {place.source}
                </Text>
                <Row>
                  {placeActions(contributions, place.center).map(
                    ({ id, label }) => (
                      <Action
                        selected
                        key={id}
                        run={() => {
                          prefill(place.center);
                          open(id);
                        }}
                      >
                        {label}
                      </Action>
                    ),
                  )}
                  {site && (
                    <Action run={() => share(place.center)}>
                      Share place link
                    </Action>
                  )}
                  <Action run={() => saved.save("Place", place.name, place)}>
                    Save place
                  </Action>
                  <Action run={() => choose(undefined)}>Back to results</Action>
                </Row>
              </>
            ) : (
              <>
                <TextInput
                  accessibilityLabel="Landmark"
                  placeholder="Find a Singapore landmark"
                  value={query}
                  onChangeText={(value) => {
                    search(value);
                  }}
                  style={{ minHeight: 48 }}
                />
                {site && (
                  <Action run={() => share(center.current)}>
                    Share map view
                  </Action>
                )}
                {[
                  ...landmarks.filter((p) =>
                    p.name.toLowerCase().includes(query.toLowerCase()),
                  ),
                ].map((p, index) => (
                  <Action
                    key={index}
                    run={() => {
                      choose(p);
                      move(p.center);
                    }}
                  >
                    {p.name} {p.detail} · {p.source}
                  </Action>
                ))}
              </>
            )}
          </Sheet>
        )}
        {(panel === "Layers" || (current && !("Panel" in current))) && (
          <Sheet close={close}>
            <Action
              run={() => update("mapping", { style: night ? "light" : "dark" })}
            >
              {night ? "Light" : "Dark"} basemap
            </Action>
            {layers.map(([id, c]) => (
              <View key={id}>
                <Action
                  selected={visible(id, c)}
                  run={() =>
                    "snapshot" in c
                      ? toggle({ ...hidden, [id]: visible(id, c) })
                      : update(id, { visible: !visible(id, c) })
                  }
                >
                  {c.name} · {visible(id, c) ? "Visible" : "Hidden"}
                </Action>
                {"snapshot" in c && <Text>{c.hint}</Text>}
              </View>
            ))}
            {layers.some(([id, c]) => "load" in c && visible(id, c)) &&
              (info ? (
                <>
                  <Text
                    accessibilityRole="link"
                    onPress={() => Linking.openURL(info.url)}
                  >
                    {info.source} · {info.accessed} · {info.freshness}
                  </Text>
                  {info.credits?.map((c) => (
                    <Text
                      key={c.url}
                      accessibilityRole="link"
                      onPress={() => Linking.openURL(c.url)}
                    >
                      {c.source}
                    </Text>
                  ))}
                  <Action run={() => Linking.openURL(info.licenceUrl)}>
                    {info.licence}
                  </Action>
                  {layers.map(([id, c]) => {
                    if (!("load" in c)) return null;
                    const settings = preference(id);
                    const groups = settings.groups as
                      Record<string, boolean> | undefined;
                    return (
                      <View key={id}>
                        <Action
                          run={() =>
                            update(id, {
                              order:
                                settings.order === "below" ? "above" : "below",
                            })
                          }
                        >
                          {settings.order === "below"
                            ? "Move above labels"
                            : "Move below labels"}
                        </Action>
                        <Action
                          run={() =>
                            update(id, {
                              opacity: settings.opacity === 50 ? 100 : 50,
                            })
                          }
                        >
                          Opacity {settings.opacity === 50 ? "50%" : "100%"}
                        </Action>
                        {[
                          { id: "", visible: true, label: info.source },
                          ...(info.groups ?? []),
                        ].map((g) => {
                          const enabled = groups?.[g.id] ?? g.visible;
                          return (
                            <Action
                              key={g.id}
                              selected={enabled}
                              run={() =>
                                update(id, {
                                  groups: { ...groups, [g.id]: !enabled },
                                })
                              }
                            >
                              {g.label}
                            </Action>
                          );
                        })}
                      </View>
                    );
                  })}
                </>
              ) : (
                <Text>Layer data unavailable or loading</Text>
              ))}
          </Sheet>
        )}
        {current && "Panel" in current && (
          <Sheet close={close}>
            <current.Panel map={map} at={destination} />
          </Sheet>
        )}
      </>
    );
  },
};
