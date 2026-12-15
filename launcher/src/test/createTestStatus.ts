import type { NetworkSnapshot, WeatherSnapshot } from "../contracts/status";
import { createStore } from "../shared/state/createStore";

export const createTestStatus = (timestamp = 0) => ({
  time: createStore(timestamp),
  network: createStore<NetworkSnapshot>({ kind: "unknown", strength: null, visible: false }),
  weather: createStore<WeatherSnapshot>({
    city: "",
    code: null,
    high: null,
    low: null,
    nextSun: null,
    nextSunAt: null,
    showLocation: false,
    temperature: null,
    timeZone: "",
    visible: false,
  }),
  dispose: () => undefined,
});
