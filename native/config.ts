// Explicit reviewed graphs keep their original trial workflow. An unpinned
// client follows the server's validated Singapore release.
export const singapore =
  process.env.EXPO_PUBLIC_AREA === "singapore" ||
  (!process.env.EXPO_PUBLIC_AREA &&
    (!process.env.EXPO_PUBLIC_GRAPH ||
      process.env.EXPO_PUBLIC_GRAPH === "current"));
export const connected =
  process.env.EXPO_PUBLIC_GRAPH || (singapore ? "current" : undefined);
