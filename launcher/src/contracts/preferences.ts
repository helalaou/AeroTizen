import type { HomeAppArrangement, HomeLayoutId } from "../shared/homeLayout";
import type { Store } from "../shared/state/createStore";

export type TimeFormat = "12" | "24";
export type TemperatureUnit = "C" | "F";
export type DateFormat = "compact" | "short" | "long" | "numeric-short" | "numeric" | "iso" | "none";
export type Theme = "classic" | "glass" | "pop" | "frost" | "gloss" | "amethyst" | "mint" | "halo" | "retro";
export type TextSize = "medium" | "large" | "veryLarge";
// "tv" follows the TV clock. "weather" follows the weather location's time zone.
export type TimeZoneSource = "tv" | "weather";
export interface CustomGradient {
  readonly angle: number;
  readonly end: string;
  readonly start: string;
}
export interface WeatherLocation {
  readonly country_code?: string;
  readonly label?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly name: string;
  readonly timezone?: string;
}
export interface SettingsValues {
  aeroClockStyle: "vertical" | "horizontal" | "minimal" | "bold";
  automaticReturn: boolean;
  background: string;
  // Names shown in aerotizen for paired Bluetooth devices, keyed by MAC address.
  bluetoothNames: Record<string, string>;
  clockLayout: "classic" | "custom";
  clockPosition: "start" | "end";
  continueWatching: boolean;
  continueWatchingApps: string[];
  continueWatchingCoverArt: boolean;
  customColour: string;
  customGradient: CustomGradient;
  dateFormat: DateFormat;
  hdmiKeepVisible: Record<string, boolean>;
  hideDisconnectedHdmi: boolean;
  home: string[];
  homeAppLayout: HomeAppArrangement;
  homeCardColumns: number;
  homeLayout: HomeLayoutId;
  inputNames: Record<string, string>;
  language: string;
  numerals: "latn" | "arab";
  performanceMode: boolean;
  showContinueWatchingHeading: boolean;
  showDate: boolean;
  showInputsHeading: boolean;
  showLiveTv: boolean;
  showNetwork: boolean;
  showTime: boolean;
  showWeather: boolean;
  speed: number;
  tempUnit: TemperatureUnit;
  textSize: TextSize;
  theme: Theme;
  timeFormat: TimeFormat;
  timeZone: TimeZoneSource;
  weatherLocation: WeatherLocation | null;
  weatherPhoto: boolean;
  weatherShowLocation: boolean;
}
export type SettingsSnapshot = Readonly<
  Omit<
    SettingsValues,
    "bluetoothNames" | "home" | "inputNames" | "weatherLocation" | "continueWatchingApps" | "hdmiKeepVisible"
  >
> & {
  readonly bluetoothNames: Readonly<Record<string, string>>;
  readonly home: readonly string[];
  readonly homeInitialized: boolean;
  readonly continueWatchingApps: readonly string[];
  readonly hdmiKeepVisible: Readonly<Record<string, boolean>>;
  readonly inputNames: Readonly<Record<string, string>>;
  readonly weatherLocation: Readonly<WeatherLocation> | null;
};
export type SettingsPreferences = Omit<SettingsValues, "home"> & { home: string[] | null };
export type SettingsDefaults = Omit<SettingsPreferences, "tempUnit" | "timeFormat"> & {
  tempUnit: TemperatureUnit | null;
  timeFormat: TimeFormat | null;
};
export interface SettingsStore extends Store<SettingsSnapshot> {
  update(patch: Partial<SettingsPreferences>): void;
}
export interface SettingsService extends SettingsStore {
  dispose(): void;
  load(): void;
}
