const ios = process.env.EXPO_PUBLIC_GOOGLE_IOS_ID;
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
        locationAlwaysAndWhenInUsePermission: false,
        locationWhenInUsePermission:
          "Centre the map or use your location as a starting point.",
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
