import {
  useState,
  useRef,
  useMemo,
  useEffect,
  useCallback,
  useReducer,
} from "react";
import {
  Alert,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  View,
  Linking,
  Share,
} from "react-native";
import {
  MapView,
  Camera,
  type CameraRef,
  ShapeSource,
  LineLayer,
  CircleLayer,
} from "@maplibre/maplibre-react-native";
import { streets } from "../web/mapping/styles";
import { site } from "./device";
import { Lines, LayerOptions, enabled } from "./layers";
import { legendEntries } from "../web/mapping/legend";
import { sketchShape } from "../web/mapping/sketch";
import { searchCatalogues } from "../web/mapping/catalogues";
import {
  placeDetail,
  suggestionDetail,
  type Place,
} from "../web/mapping/landmarks";
import type {
  Sketch,
  Point,
  PointLayer,
  Publication,
} from "../web/mapping/contract";
import type { Workspace } from "./platform";
import { mapLink, placeActions, type Contribution } from "./contract";
import { Action, Row, Sheet, IconButton, LineSample } from "./ui";
export type { Contribution } from "./contract";
const style = streets(),
  dark = streets(true);
const singapore: Point = [103.82, 1.35];
const initial = { centerCoordinate: singapore, zoomLevel: 10.6 };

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
          <Text
            accessibilityRole="link"
            onPress={() =>
              Linking.openURL("https://data.gov.sg/open-data-licence")
            }
          >
            {" "}
            · data.gov.sg
          </Text>
        </Text>
      </View>
    );
  },
  View({ contributions, panel, open, locate, preference, update }) {
    const camera = useRef<CameraRef>(null);
    const center = useRef(singapore);
    const select = useRef<(p: Point) => void>(() => {});
    const [bounds, clip] = useState([103.5, 1.1, 104.15, 1.55]);
    const [hidden, toggle] = useState<Record<string, boolean>>({});
    const [info, setInfo] = useState<Record<string, Publication | undefined>>(
      {},
    );
    const publish = useCallback(
      (id: string, data?: Publication) =>
        setInfo((previous) => ({ ...previous, [id]: data })),
      [],
    );
    const catalog = Object.values(info).find(
      (p) => p?.places && p.freshness !== "expired",
    );
    const { search: searchIndex, update: catalogue } = useMemo(
      () => searchCatalogues(() => center.current),
      [],
    );
    const [, refresh] = useReducer((value) => value + 1, 0);
    useEffect(() => searchIndex.onChange?.(refresh), [searchIndex]);
    useEffect(() => {
      if (!catalog?.places) return;
      const c = new AbortController();
      catalogue("places", "loading");
      catalog
        .places(c.signal)
        .then((items) => {
          if (!c.signal.aborted) catalogue("places", items);
        })
        .catch(() => {
          if (!c.signal.aborted) catalogue("places");
        });
      return () => {
        c.abort();
        catalogue("places");
      };
    }, [catalog?.version, catalogue]);
    const mapHeight = useRef(620);
    const [place, choose] = useState<Place>();
    const [destination, prefill] = useState<Place>();

    const zoom = useRef(initial.zoomLevel);
    function share(point: Point) {
      if (!site) return;
      void Share.share({ message: mapLink(site, point, zoom.current) }).catch(
        () => Alert.alert("Sharing unavailable"),
      );
    }
    const [query, search] = useState("");
    const matches = panel === "Search" && !place ? searchIndex(query) : [];
    const [drawing, draw] = useState<{
      points: Point[];
      shape?: ReturnType<typeof sketchShape>;
    }>({
      points: [],
    });
    const map = useMemo<Sketch>(
      () => ({
        center: () => center.current,
        search: searchIndex,
        select(fn) {
          select.current = fn;
        },
        draw(points, strokes) {
          draw({
            points: points.filter((p): p is Point => !!p),
            shape: strokes?.length ? sketchShape(strokes) : undefined,
          });
        },
        fit(points) {
          const xs = points.map((p) => p[0]),
            ys = points.map((p) => p[1]);
          camera.current?.fitBounds(
            [Math.max(...xs), Math.max(...ys)],
            [Math.min(...xs), Math.min(...ys)],
            [56, 34, Math.ceil(mapHeight.current * 0.54) + 25, 34],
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
    const legend = legendEntries(
      layers.flatMap(([id, c]) => {
        const pub = "load" in c && info[c.id];
        return pub &&
          pub.freshness !== "expired" &&
          visible(id, c) &&
          preference(id).opacity !== 0
          ? enabled(pub.groups, preference(id))
          : [];
      }),
    );
    const night = preference("mapping").style === "dark";
    useEffect(() => {
      if (panel !== "Search") choose(undefined);
      if (!current || !("Panel" in current)) prefill(undefined);
    }, [panel, current]);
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
        <View
          style={{ flex: 1 }}
          onLayout={(e) => {
            mapHeight.current = e.nativeEvent.layout.height;
          }}
        >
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
                (visible(id, c) || ("load" in c && !!c.initialGroups)) &&
                ("load" in c ? (
                  <Lines
                    key={id}
                    plugin={c}
                    bounds={bounds}
                    publish={publish}
                    preview={!!drawing.shape}
                    planning={!!current && "Panel" in current}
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
            {!!drawing.shape && (
              <ShapeSource id="sketch" shape={drawing.shape}>
                <LineLayer
                  id="path-halo"
                  style={{
                    lineColor: "white",
                    lineWidth: 11,
                    lineJoin: "round",
                    lineCap: "round",
                  }}
                />
                {[false, true].map((dashed) => (
                  <LineLayer
                    key={String(dashed)}
                    id={dashed ? "path-dashed" : "path"}
                    filter={["==", ["get", "dashed"], dashed]}
                    style={{
                      lineColor: ["get", "color"],
                      lineWidth: dashed ? 8 : 6,
                      lineJoin: "round",
                      lineCap: dashed ? "butt" : "round",
                      ...(dashed ? { lineDasharray: [1.5, 1] } : {}),
                    }}
                  />
                ))}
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
        </View>
        {!panel && (
          <>
            <View style={styles.bar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search places"
                style={styles.search}
                onPress={() => open("Search")}
              >
                <Text numberOfLines={1} style={styles.searchLabel}>
                  Search places
                </Text>
              </Pressable>
              {[...contributions].map(
                ([id, c]) =>
                  "Panel" in c && (
                    <Action selected key={id} run={() => open(id)}>
                      {c.name}
                    </Action>
                  ),
              )}
            </View>
            <View style={[styles.fab, { top: 76 }]}>
              <IconButton
                name="layers"
                label="Map layers"
                run={() => open("Layers")}
              />
            </View>
            {legend.length > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => open("Legend")}
                style={styles.legend}
              >
                <View style={{ gap: 3 }}>
                  {legend.slice(0, 3).map((entry) => (
                    <LineSample
                      key={entry.labels[0]}
                      color={entry.color}
                      dashed={entry.dashed}
                    />
                  ))}
                </View>
                <Text style={{ fontWeight: "700", color: "#17332e" }}>
                  Map legend
                </Text>
              </Pressable>
            )}
            {!!locate && (
              <View style={[styles.fab, { bottom: 16 }]}>
                <IconButton
                  name="crosshair"
                  label="Locate me"
                  run={() =>
                    void locate()
                      .then((c) => move([c.longitude, c.latitude]))
                      .catch((e) => Alert.alert(String(e)))
                  }
                />
              </View>
            )}
          </>
        )}
        {panel === "Legend" && (
          <Sheet close={close}>
            <Text
              accessibilityRole="header"
              style={{ fontWeight: "700", fontSize: 18 }}
            >
              Map legend
            </Text>
            {legend.map(({ color, dashed, labels }) => (
              <View
                key={labels[0]}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  alignItems: "center",
                  paddingVertical: 4,
                }}
              >
                <LineSample color={color} dashed={dashed} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "600", color: "#17332e" }}>
                    {labels[0]}
                  </Text>
                  {labels.slice(1).map((label) => (
                    <Text key={label} style={{ color: "#4a645e" }}>
                      {label}
                    </Text>
                  ))}
                </View>
              </View>
            ))}
            <Action run={() => open("Layers")}>Manage layers</Action>
          </Sheet>
        )}
        {panel === "Search" && (
          <Sheet close={close}>
            {place ? (
              <>
                <Text>
                  {[place.name, placeDetail(place), place.source]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Row>
                  {placeActions(contributions, place.center).map(
                    ({ id, label }) => (
                      <Action
                        selected
                        key={id}
                        run={() => {
                          prefill(place);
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
                  <Action run={() => choose(undefined)}>Back to results</Action>
                </Row>
              </>
            ) : (
              <>
                <TextInput
                  accessibilityLabel="Search places"
                  placeholder="Place, address or postal code"
                  autoCorrect={false}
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
                {!matches.length && (
                  <Text>
                    {searchIndex.loading
                      ? "Loading places…"
                      : "No local matches. Try a place, postal code or coordinates."}
                  </Text>
                )}
                {matches.map((p, index) => (
                  <Action
                    key={index}
                    run={() => {
                      choose(p);
                      move(p.center);
                    }}
                  >
                    {[p.name, suggestionDetail(p, matches)]
                      .filter(Boolean)
                      .join(" · ")}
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
                {"load" in c &&
                  visible(id, c) &&
                  (info[c.id] ? (
                    <LayerOptions
                      data={info[c.id]!}
                      settings={preference(id)}
                      update={(next) => update(id, next)}
                    />
                  ) : (
                    <Text>Layer data unavailable or loading</Text>
                  ))}
              </View>
            ))}
          </Sheet>
        )}
        {current && "Panel" in current && (
          <Sheet close={close}>
            <current.Panel
              map={map}
              at={destination?.center}
              name={destination?.name}
            />
          </Sheet>
        )}
      </>
    );
  },
};

const shadow = {
  elevation: 5,
  shadowColor: "#122d25",
  shadowOpacity: 0.15,
  shadowRadius: 8,
};
const styles = StyleSheet.create({
  bar: {
    ...shadow,
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: "white",
    padding: 5,
    paddingLeft: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 30,
    borderCurve: "continuous",
  },
  search: { flex: 1, minHeight: 44, justifyContent: "center", paddingLeft: 6 },
  searchLabel: { color: "#4a645e", fontSize: 16 },
  legend: {
    ...shadow,
    position: "absolute",
    bottom: 36,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 15,
    backgroundColor: "white",
    borderRadius: 24,
  },
  fab: {
    ...shadow,
    position: "absolute",
    right: 12,
    backgroundColor: "white",
    borderRadius: 24,
    borderCurve: "continuous",
  },
});
