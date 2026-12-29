const ios = process.env.EXPO_PUBLIC_GOOGLE_IOS_ID;
// Only the explicitly selected small navigation trials use background tracking.
const guidance =
  process.env.EXPO_PUBLIC_AREA === "trial" && !process.env.EXPO_PUBLIC_GRAPH;
module.exports = {
  name: "AlwaysPCN",
  slug: "alwayspcn",
  scheme: "alwayspcn",
  version: "0.1.0",
  ios: { bundleIdentifier: "sg.alwayspcn.app" },
  android: {
    package: "sg.alwayspcn.app",
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION"],
  },
  plugins: [
    "expo-dev-client",
    "expo-secure-store",
    "@maplibre/maplibre-react-native",
    [
      "expo-location",
      {
        locationAlwaysPermission: false,
        isIosBackgroundLocationEnabled: guidance,
        isAndroidBackgroundLocationEnabled: guidance,
        isAndroidForegroundServiceEnabled: guidance,
        locationAlwaysAndWhenInUsePermission: !guidance
          ? false
          : "Continue guidance during your trip when you lock your phone or switch apps.",
        locationWhenInUsePermission: guidance
          ? "Centre the map or follow your route when you start navigation."
          : "Centre the map or use your location as a starting point.",
      },
    ],
    ...(ios
      ? [
          [
            "@react-native-google-signin/google-signin",
            { iosUrlScheme: ios.split(".").reverse().join(".") },
          ],
        ]
      : []),
  ],
};
