import * as Speech from "expo-speech";
import { watch } from "./location";
import * as Location from "expo-location";
import * as Store from "expo-secure-store";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { Platform } from "react-native";
import { client } from "./api";
export const site = process.env.EXPO_PUBLIC_API_URL;
export const api = site ? client(site) : undefined;
const key = "alwayspcn.session";
export async function restore() {
  const stored = await Store.getItemAsync(key);
  if (stored) {
    const value = JSON.parse(stored);
    if (value.site === site) api?.session(value.signed);
  }
}
export async function login() {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_ID;
  const { audience } = (await api?.json("session")) ?? {};
  if (!audience || !api || (Platform.OS === "ios" && !iosClientId))
    throw Error("Google sign-in is not configured");
  GoogleSignin.configure({ webClientId: audience, iosClientId });
  await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  if (result.type === "cancelled") return false;
  const token = result.data.idToken;
  if (!token) throw Error("Missing identity token");
  const { signed } = await api.json("auth/installed", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
  await Store.setItemAsync(key, JSON.stringify({ site, signed }), {
    keychainAccessible: Store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  api.session(signed);
  return true;
}
export async function logout() {
  const results = await Promise.allSettled([
    api?.logout(),
    Store.deleteItemAsync(key),
    GoogleSignin.signOut(),
  ]);
  if (results[1].status === "rejected")
    throw Error("Device credential removal failed");
  if (results[0].status === "rejected")
    throw Error("Offline. Remote session may remain valid until expiry.");
}
export async function locate() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted)
    throw Error("Enable location in Settings or pan the map manually.");
  return (
    await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })
  ).coords;
}

export const services = {
  location: {
    locate,
    watch,
    getForegroundPermissionsAsync: Location.getForegroundPermissionsAsync,
    getBackgroundPermissionsAsync: Location.getBackgroundPermissionsAsync,
    requestForegroundPermissionsAsync:
      Location.requestForegroundPermissionsAsync,
    requestBackgroundPermissionsAsync:
      Location.requestBackgroundPermissionsAsync,
  },
  speech: { speak: Speech.speak, stop: Speech.stop },
};
