import { singapore } from "./config";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  Alert,
  BackHandler,
  Platform,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { catalog, resources } from "../web/catalog";
import { authorizedServices, library, type Flags } from "../web/plugins";
import { defaults, type Choices } from "../web/workspace";
import type { SavedItem } from "../web/saved";
import { destinations, type Build } from "./platform";
import { services, api, login, logout, restore, locate, site } from "./device";
import { Action, Row, Sheet, IconButton } from "./ui";

export function Shell<T>({
  build: { workspace, plugins },
}: {
  build: Build<T>;
}) {
  const [flags, apply] = useState<Flags>({});
  const [account, setAccount] = useState("");
  const [choices, setChoices] = useState<Choices>();
  const [panel, open] = useState("");
  const [items, list] = useState<SavedItem[]>([]);
  const { width } = useWindowDimensions();
  const access = useMemo(
    () => library(catalog, resources, flags, !!account, Platform.OS),
    [flags, account],
  );
  const selected = useMemo(
    () => choices ?? defaults(catalog, access.guest),
    [choices, access],
  );
  const active = useMemo(
    () => access.active([...new Set([workspace.id, ...selected.enabled])]),
    [access, selected, workspace],
  );
  const revision = useRef(0);
  const headers = { "X-Account": account };
  function guest() {
    revision.current++;
    setAccount("");
    setChoices(undefined);
    list([]);
    open("");
  }
  async function refresh() {
    const stamp = ++revision.current;
    const profile = await api?.json("session");
    if (stamp !== revision.current) return;
    if (!profile?.account) return guest();
    const id = profile.account.id;
    const state = await api?.json("workspace", {
      headers: { "X-Account": id },
    });
    if (stamp !== revision.current) return;
    setAccount(id);
    setChoices(state);
    open("");
  }
  useEffect(() => {
    if (!site) return;
    void restore()
      .then(refresh)
      .catch(() => Alert.alert("Account offline", "Continue as a guest."));
    let done = false,
      retry: ReturnType<typeof setTimeout>;
    function connect() {
      const socket = new WebSocket(
        site!.replace(/^https:/, "wss:").replace(/\/?$/, "/") + "api/plugins",
      );
      socket.onmessage = (e) => {
        if (!done) apply(JSON.parse(e.data));
      };
      socket.onclose = () => {
        if (!done)
          retry = setTimeout(() => {
            disconnect = connect();
          }, 4000);
      };
      return () => socket.close();
    }
    let disconnect = connect();
    return () => {
      done = true;
      clearTimeout(retry);
      disconnect();
    };
  }, []);
  useEffect(() => {
    if (!panel) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      open("");
      return true;
    });
    if (plugins.some((p) => p.id === panel) && !active.includes(panel))
      open("");
    return () => sub.remove();
  }, [panel, active, plugins]);
  async function change(next: Choices) {
    const stamp = revision.current;
    try {
      if (
        account &&
        !(
          await api?.request("workspace", {
            method: "PUT",
            headers,
            body: JSON.stringify(next),
          })
        )?.ok
      )
        throw Error();
      if (stamp === revision.current) setChoices(next);
    } catch {
      Alert.alert("Could not update plugins");
    }
  }
  const { contributions, handlers, saved } = useMemo(() => {
    const contributions = new Map<string, T>(),
      handlers = new Map<string, (value: object) => void>();
    function scope(id: string): import("../web/saved").Saved {
      const allowed = catalog
        .find((p) => p.id === id)
        ?.permissions.includes("saved");
      return {
        register(kind, handler) {
          if (allowed) handlers.set(id + "/" + kind, handler);
        },
        save(kind, name, value) {
          if (!allowed) return;
          if (!account) return open("Account");
          void api
            ?.request("saved", {
              method: "PUT",
              headers,
              body: JSON.stringify({
                plugin: id,
                id: randomUUID(),
                kind,
                name,
                value,
              }),
            })
            .then((r) => Alert.alert(r.ok ? "Saved" : "Could not save"))
            .catch(() => Alert.alert("Could not save"));
        },
      };
    }
    for (const p of plugins) {
      const manifest = catalog.find((m) => m.id === p.id);
      if (
        !active.includes(p.id) ||
        manifest?.version !== p.version ||
        !manifest.extends.includes(workspace.id) ||
        !manifest.permissions.includes("dataset") ||
        !manifest.datasets.includes(p.dataset)
      )
        continue;
      contributions.set(
        p.id,
        p.contribute(
          (params, signal, body) => {
            if (!api) return Promise.reject(Error("Set EXPO_PUBLIC_API_URL"));
            return api.request(p.dataset + "?" + params, {
              signal,
              ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
            });
          },
          scope(p.id),
          () => open(p.id),
          authorizedServices(manifest, services),
        ),
      );
    }
    return { contributions, handlers, saved: scope(workspace.id) };
  }, [active, account, plugins, workspace]);
  useEffect(() => {
    if (panel !== "Saved" || !account) return;
    let current = true;
    list([]);
    void api
      ?.json("saved", { headers })
      .then((rows) => {
        if (current) list(rows);
      })
      .catch(() => Alert.alert("Saved items unavailable"));
    return () => {
      current = false;
    };
  }, [panel, account, active]);
  const close = () => open("");
  const Workspace = workspace.View;
  const host = catalog.find(
    (p) =>
      p.id === workspace.id && workspace.version === p.version && p.workspace,
  );
  if (!host || !active.includes(host.id))
    return <Text>Workspace unavailable</Text>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <View style={{ flex: 1 }}>
        <Workspace
          key={account}
          saved={saved}
          preference={(id) => selected.preferences[id] ?? {}}
          update={(id, settings) => {
            if (!active.includes(id)) return;
            void change({
              ...selected,
              preferences: {
                ...selected.preferences,
                [id]: { ...selected.preferences[id], ...settings },
              },
            });
          }}
          contributions={contributions}
          panel={panel}
          open={open}
          locate={host.permissions.includes("location") ? locate : undefined}
        />
        {singapore && !panel && (
          <View
            style={{ position: "absolute", left: 18, top: 18, elevation: 7 }}
          >
            <IconButton label="Menu" name="menu" run={() => open("Menu")} />
          </View>
        )}
        {singapore && panel === "Menu" && (
          <Sheet close={close}>
            <Action run={() => open("Account")}>
              {account ? "Account" : "Sign in"}
            </Action>
            <Action run={() => open("Plugins")}>Plugins</Action>
          </Sheet>
        )}
        {!singapore && (
          <View style={{ position: "absolute", right: 8, top: 8 }}>
            <Action run={() => open("Account")}>
              {account ? "Account" : "Sign in"}
            </Action>
          </View>
        )}
        {panel === "Account" && (
          <Sheet close={close}>
            {account ? (
              <Action
                run={() => {
                  guest();
                  void logout().catch((e) => Alert.alert(e.message));
                }}
              >
                Log out
              </Action>
            ) : (
              <Action
                run={() =>
                  void login()
                    .then((ok) => (ok ? refresh() : undefined))
                    .catch(() =>
                      Alert.alert(
                        "Sign-in unavailable",
                        "Check configuration and connection.",
                      ),
                    )
                }
              >
                Continue with Google
              </Action>
            )}
            <Text>Location is requested only when you tap Locate.</Text>
          </Sheet>
        )}
        {!singapore && panel === "Saved" && (
          <Sheet close={close}>
            {!account ? (
              <Action run={() => open("Account")}>
                Sign in to open saved items
              </Action>
            ) : items.length === 0 ? (
              <Text>No saved items</Text>
            ) : (
              items.map((item) => (
                <Action
                  key={item.id}
                  run={() => {
                    const restore = handlers.get(item.plugin + "/" + item.kind);
                    if (!restore)
                      return Alert.alert(
                        "This item is unavailable on this build",
                      );
                    try {
                      restore(item.value);
                    } catch {
                      Alert.alert("Invalid saved item");
                    }
                  }}
                >
                  {item.name} · {item.kind}
                </Action>
              ))
            )}
          </Sheet>
        )}
        {panel === "Plugins" && (
          <Sheet close={close}>
            {catalog
              .filter((p) => plugins.some((item) => item.id === p.id))
              .map((p) => (
                <View key={p.id}>
                  <Text>{p.name}</Text>
                  <Row>
                    {active.includes(p.id) && (
                      <Action run={() => open(p.id)}>Open {p.name}</Action>
                    )}
                    {(account || !active.includes(p.id)) && (
                      <Action
                        run={() => {
                          try {
                            const enabled = active.includes(p.id);
                            const changes = enabled
                              ? access.disable(p.id, active)
                              : access.enable(p.id, active);
                            Alert.alert(
                              enabled ? "Disable plugins?" : "Enable plugins?",
                              changes.join(", "),
                              [
                                { text: "Cancel" },
                                {
                                  text: "Confirm",
                                  onPress: () =>
                                    void change({
                                      ...selected,
                                      enabled: enabled
                                        ? selected.enabled.filter(
                                            (id) => !changes.includes(id),
                                          )
                                        : [
                                            ...new Set([
                                              ...selected.enabled,
                                              ...changes,
                                            ]),
                                          ],
                                    }),
                                },
                              ],
                            );
                          } catch (e) {
                            Alert.alert(String(e), "");
                          }
                        }}
                      >
                        {active.includes(p.id) ? "Disable" : "Enable"}
                      </Action>
                    )}
                    {!singapore && active.includes(p.id) && (
                      <Action
                        run={() =>
                          void change({
                            ...selected,
                            pins: [
                              p.id,
                              ...selected.pins.filter((id) => id !== p.id),
                            ],
                          })
                        }
                      >
                        Pin first
                      </Action>
                    )}
                    {!account && !access.guest(p) && (
                      <Action run={() => open("Account")}>Sign in</Action>
                    )}
                  </Row>
                </View>
              ))}
          </Sheet>
        )}
      </View>
      {workspace.Footer && <workspace.Footer />}
      {!singapore && (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-around",
            paddingVertical: 6,
          }}
        >
          {[
            "",
            "Plugins",
            "Saved",
            ...destinations(width, selected, [...contributions.keys()]),
          ].map((id) => (
            <Action key={id} selected={panel === id} run={() => open(id)}>
              {catalog.find((p) => p.id === id)?.name ?? (id || "Map")}
            </Action>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}
