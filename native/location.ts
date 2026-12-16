import * as Location from "expo-location";
import * as Tasks from "expo-task-manager";
import type { Watch } from "./tracking";

const name = "alwayspcn.routing.guidance";
type Receive = (position?: Location.LocationObject) => void;
let receive: Receive | undefined;

// Serialize shared OS task operations across rapid panel close/reopen.
let operations = Promise.resolve();
function serialize(action: () => Promise<void>) {
  const result = operations.then(action);
  operations = result.catch(() => {});
  return result;
}
async function unregister() {
  if (await Location.hasStartedLocationUpdatesAsync(name))
    await Location.stopLocationUpdatesAsync(name);
}

Tasks.defineTask<{ locations: Location.LocationObject[] }>(
  name,
  async ({ data, error }) => {
    if (!receive)
      return serialize(async () => {
        if (!receive) await unregister();
      });
    receive(error ? undefined : data?.locations?.at(-1));
  },
);
// A cold start has no live journey. Do not restore a task from disk.
void serialize(unregister).catch(() => {});

export const watch: Watch = async (background, deliver) => {
  function position(fix?: Location.LocationObject) {
    if (!fix) return deliver("lost");
    const { coords, timestamp } = fix;
    if (Date.now() - timestamp > 15000) return;
    deliver({
      time: timestamp,
      accuracy: coords.accuracy ?? Infinity,
      point: [coords.longitude, coords.latitude],
      heading:
        coords.heading !== null && coords.heading >= 0 ? coords.heading : null,
    });
  }
  const options = {
    accuracy: Location.Accuracy.High,
    distanceInterval: 2,
    timeInterval: 2000,
  };
  if (!background) {
    const sub = await Location.watchPositionAsync(options, position, () =>
      deliver("lost"),
    );
    return async () => sub.remove();
  }
  await serialize(async () => {
    await unregister();
    receive = position;
    try {
      await Location.startLocationUpdatesAsync(name, {
        ...options,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "AlwaysPCN navigation",
          notificationBody:
            "Using location for guidance. Open Plan route to end navigation.",
          killServiceOnDestroy: true,
        },
      });
    } catch (error) {
      receive = undefined;
      await unregister();
      throw error;
    }
  });
  return async () => {
    await serialize(async () => {
      if (receive !== position) return;
      receive = undefined;
      await unregister();
    });
  };
};
