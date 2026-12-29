import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ShapeSource, LineLayer } from "@maplibre/maplibre-react-native";
import type { LinePlugin, Publication, Key } from "../web/mapping/contract";
import { Action, Row } from "./ui";

type Settings = Record<string, unknown>;
function enabled(options: Key[], settings: Settings) {
  const choices = settings.groups as Record<string, boolean> | undefined;
  return options.filter((g) => choices?.[g.id] ?? g.visible);
}

export function Lines({
  plugin,
  bounds,
  settings,
  publish,
  preview,
  planning,
}: {
  plugin: LinePlugin;
  bounds: number[];
  settings: Settings;
  publish: (id: string, p?: Publication) => void;
  preview: boolean;
  planning: boolean;
}) {
  const [data, update] = useState<Publication>();
  const requested = JSON.stringify(
    settings.visible === false
      ? []
      : settings.groups && data?.sources
        ? enabled(data.groups ?? [], settings).map((g) => g.id)
        : plugin.initialGroups,
  );
  useEffect(() => {
    let current: AbortController | undefined;
    const refresh = async () => {
      current?.abort();
      const c = (current = new AbortController());
      const timeout = setTimeout(() => c.abort(), 20000);
      try {
        const next =
          (await plugin.load(
            bounds,
            c.signal,
            requested ? JSON.parse(requested) : undefined,
          )) ?? undefined;
        if (current === c && !c.signal.aborted) {
          update(next);
          publish(plugin.id, next);
        }
      } catch {
        if (current === c) {
          update(undefined);
          publish(plugin.id);
        }
      } finally {
        clearTimeout(timeout);
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      clearInterval(timer);
      const c = current;
      current = undefined;
      c?.abort();
    };
  }, [plugin, bounds, requested, publish]);
  useEffect(() => () => publish(plugin.id), [plugin.id, publish]);
  const shape = useMemo(() => {
    if (!data || data.freshness === "expired") return;
    const groups = enabled(
      data.sources
        ? (data.groups ?? [])
        : [
            { id: "", label: data.source, visible: true, color: plugin.color },
            ...(data.groups ?? []),
          ],
      settings,
    );
    const keys = new Map(groups.map((g) => [g.id, g]));
    return {
      ...data.data,
      features: data.data.features.flatMap((f) => {
        const group = keys.get(f.properties?.source ?? "");
        return group
          ? [
              {
                ...f,
                properties: {
                  ...f.properties,
                  color: group.color,
                  dashed: !!group.dashed,
                },
              },
            ]
          : [];
      }),
    };
  }, [data, plugin.color, settings.groups]);
  if (settings.visible === false || !shape) return null;
  const opacity =
    (typeof settings.opacity === "number" ? settings.opacity / 100 : 1) *
    (preview ? 0.38 : 1);
  const below = settings.order !== "above";
  return (
    <ShapeSource
      id={plugin.id}
      shape={shape}
      onPress={
        planning
          ? undefined
          : (e) => {
              const props = e.features[0]?.properties;
              if (!props) return;
              const detail = plugin.describe(props);
              Alert.alert(detail.title, detail.detail);
            }
      }
    >
      {[false, true].map((dashed) => (
        <LineLayer
          key={String(below) + dashed}
          id={plugin.id + (dashed ? "-dashed" : "-lines")}
          belowLayerID={below ? "roads" : undefined}
          filter={["==", ["get", "dashed"], dashed]}
          style={{
            lineColor: ["get", "color"],
            lineWidth: [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              1.5,
              14,
              4,
              18,
              7,
            ],
            lineOpacity: opacity,
            ...(dashed ? { lineDasharray: [2, 2] } : {}),
          }}
        />
      ))}
    </ShapeSource>
  );
}

export function LayerOptions({
  data,
  settings,
  update,
}: {
  data: Publication;
  settings: Settings;
  update: (next: Settings) => void;
}) {
  const [section, open] = useState("");
  const [sources, show] = useState(false);
  const groups: Key[] = data.sources
    ? (data.groups ?? [])
    : [
        { id: "", label: data.source, color: "#00845e", visible: true },
        ...(data.groups ?? []),
      ];
  const active = new Set(enabled(groups, settings).map((g) => g.id));
  const categories = [...new Set(groups.map((g) => g.section ?? "Paths"))];
  const set = (ids: Set<string>) =>
    update({
      groups: Object.fromEntries(groups.map((g) => [g.id, ids.has(g.id)])),
    });
  return (
    <View style={styles.group}>
      {!!data.notice && <Text>{data.notice}</Text>}
      {data.freshness === "expired" ? (
        <Text>Expired · Paths hidden</Text>
      ) : (
        <>
          <Row>
            {data.presets?.options.map((p) => (
              <Action
                key={p.label}
                selected={groups.every(
                  (g) => active.has(g.id) === p.ids.includes(g.id),
                )}
                run={() => set(new Set(p.ids))}
              >
                {p.label}
              </Action>
            ))}
          </Row>
          {categories.map((category) => (
            <View key={category}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: section === category }}
                style={styles.row}
                onPress={() => open(section === category ? "" : category)}
              >
                <Text style={styles.name}>{category}</Text>
                <Text>{section === category ? "−" : "+"}</Text>
              </Pressable>
              {section === category &&
                groups
                  .filter((g) => (g.section ?? "Paths") === category)
                  .map((g) => (
                    <Pressable
                      key={g.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active.has(g.id) }}
                      style={styles.row}
                      onPress={() => {
                        const next = new Set(active);
                        if (!next.delete(g.id)) next.add(g.id);
                        set(next);
                      }}
                    >
                      <View
                        style={{
                          width: 16,
                          height: 4,
                          backgroundColor: g.color,
                        }}
                      />
                      <Text style={{ flex: 1 }}>
                        {g.label}
                        {g.zoomIn ? " · Zoom in" : ""}
                      </Text>
                      <Text>{active.has(g.id) ? "✓" : ""}</Text>
                    </Pressable>
                  ))}
            </View>
          ))}
          <Row>
            <Action
              run={() =>
                update({
                  order: settings.order === "above" ? "below" : "above",
                })
              }
            >
              {settings.order === "above" ? "Below labels" : "Above labels"}
            </Action>
            <Action
              run={() =>
                update({ opacity: settings.opacity === 50 ? 100 : 50 })
              }
            >
              Opacity {settings.opacity === 50 ? "50%" : "100%"}
            </Action>
          </Row>
        </>
      )}
      <Action run={() => show(!sources)}>Data sources</Action>
      {sources &&
        (data.sources ? (
          data.sources.map((source) => (
            <View key={source.id}>
              <Text
                accessibilityRole="link"
                onPress={() => Linking.openURL(source.sourceUrl)}
                style={styles.link}
              >
                {source.attribution} · {source.freshness} · {source.accessed}
              </Text>
              <Text
                accessibilityRole="link"
                onPress={() => Linking.openURL(source.licenceUrl)}
                style={styles.link}
              >
                {source.licence}
              </Text>
              {source.download && process.env.EXPO_PUBLIC_API_URL && (
                <Action
                  run={() => {
                    const base = process.env.EXPO_PUBLIC_API_URL!.replace(
                      /\/?$/,
                      "/",
                    );
                    void Linking.openURL(
                      new URL(source.download!.url, base).href,
                    );
                  }}
                >
                  {source.download.label}
                </Action>
              )}
            </View>
          ))
        ) : (
          <>
            <Text
              accessibilityRole="link"
              onPress={() => Linking.openURL(data.url)}
              style={styles.link}
            >
              {data.source} · {data.accessed} · {data.freshness}
            </Text>
            {data.credits?.map((c) => (
              <Text
                key={c.url}
                accessibilityRole="link"
                onPress={() => Linking.openURL(c.url)}
                style={styles.link}
              >
                {c.source}
              </Text>
            ))}
            <Action run={() => Linking.openURL(data.licenceUrl)}>
              {data.licence}
            </Action>
          </>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8, paddingVertical: 6 },
  row: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderTopColor: "#dce6e2",
    borderTopWidth: 1,
  },
  name: { fontSize: 15, fontWeight: "600", color: "#17332e" },
  link: {
    paddingVertical: 10,
    color: "#006951",
    textDecorationLine: "underline",
  },
});
