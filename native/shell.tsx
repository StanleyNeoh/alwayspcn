import { useEffect, useMemo, useState, useRef } from "react";
import { Alert, BackHandler, Platform, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { catalog, resources } from "../web/catalog";
import { authorizedServices, library, type Flags } from "../web/plugins";
import { defaults, type Choices } from "../web/workspace";
import type { Build } from "./platform";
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
        site!.replace(/^https:/, "wss:") + "/api/plugins",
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
  const contributions = useMemo(() => {
    const contributions = new Map<string, T>();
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
          authorizedServices(manifest, services),
        ),
      );
    }
    return contributions;
  }, [active, plugins, workspace]);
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
        {!panel && (
          <View
            style={{ position: "absolute", left: 18, top: 18, elevation: 7 }}
          >
            <IconButton label="Menu" name="menu" run={() => open("Menu")} />
          </View>
        )}
        {panel === "Menu" && (
          <Sheet close={close}>
            <Action run={() => open("Account")}>
              {account ? "Account" : "Sign in"}
            </Action>
            <Action run={() => open("Plugins")}>Plugins</Action>
          </Sheet>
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
            <Text>Location is requested only when you choose to use it.</Text>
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
    </SafeAreaView>
  );
}
