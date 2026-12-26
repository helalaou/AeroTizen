import type { RefObject } from "preact";

import type { BackgroundGraphics, BackgroundPreview } from "../contracts/backgrounds";
import type { BluetoothService } from "../contracts/bluetooth";
import type { DeviceInfo } from "../contracts/deviceInfo";
import type { LearnIpControlResult } from "../contracts/ipControl";
import type {
  AppPresentation,
  BackgroundOption,
  ClockFormatter,
  ContinueSource,
  InputOption,
  InstalledApp,
  LauncherConfig,
  SettingsBridge,
} from "../contracts/launcher";
import type {
  DateFormat,
  SettingsSnapshot,
  SettingsStore,
  SettingsValues,
  TemperatureUnit,
  TextSize,
  Theme,
  TimeFormat,
  TimeZoneSource,
  WeatherLocation,
} from "../contracts/preferences";
import type { WeatherSnapshot } from "../contracts/status";
import type { LauncherUpdateNotice } from "../contracts/updates";
import type { MessageKey } from "../shared/i18n/catalogues";
import type { Navigation } from "../shared/navigation/createNavigation";
import type { MutableStore, Store } from "../shared/state/createStore";

import type { Category, SettingsDrawerState } from "./layout/categories";
import type { ColourChannel, ColourPickerDraft } from "./state/colourPicker";
export interface SettingsInventorySnapshot {
  readonly apps: readonly Readonly<InstalledApp>[];
  readonly continueMessage: MessageKey | "";
  readonly continueSources: readonly ContinueSource[];
  readonly inputs: readonly InputOption[];
}
export interface SettingsInventory extends Store<SettingsInventorySnapshot> {
  dispose(): void;
}
export interface SettingsServices {
  applyBackground(): void;
  applyCardSize(): void;
  applyClock(): void;
  applySpeed(speed: number): void;
  backgrounds: readonly BackgroundOption[];
  backgroundWebGL: BackgroundGraphics;
  bluetooth: BluetoothService;
  canLearnIpControlInput(): boolean;
  clearHomeFocus(): void;
  clock: ClockFormatter;
  config: LauncherConfig;
  describeApp(app: InstalledApp): AppPresentation;
  finishEditing(): void;
  learnIpControlInput(): Promise<LearnIpControlResult>;
  openStore(): void;
  previewBackground(preview: BackgroundPreview | null): void;
  readDeviceInfo(done: (info: DeviceInfo) => void): () => void;
  searchLocations(query: string, done: (results: WeatherLocation[] | null) => void): () => void;
  useSamsungHome(): void;
  weather: Store<WeatherSnapshot>;
}
export interface SettingsActions {
  adjustColour(channel: ColourChannel, direction: number): void;
  adjustGradientAngle(direction: number): void;
  closeColourPicker(apply: boolean): void;
  openColourPicker(): void;
  openGradientPicker(): void;
  openStore(): void;
  saveInputName(port: string, value: string): void;
  setAutomaticReturn(enabled: boolean): void;
  setBackground(background: string): void;
  // An empty name removes the device's local name.
  setBluetoothName(address: string, name: string): void;
  setClockLayout(layout: "classic" | SettingsValues["aeroClockStyle"]): void;
  setClockPosition(position: SettingsValues["clockPosition"]): void;
  setContinueWatching(enabled: boolean): void;
  setContinueWatchingCoverArt(enabled: boolean): void;
  setContinueWatchingHeadingVisible(visible: boolean): void;
  setDateFormat(format: DateFormat): void;
  setDateVisible(visible: boolean): void;
  setGradientStop(stop: 0 | 1): void;
  setHdmiKeepVisible(port: string, keep: boolean): void;
  setHdmiVisibility(hide: boolean): void;
  setHomeAppLayout(layout: SettingsValues["homeAppLayout"]): void;
  setHomeCardColumns(columns: number): void;
  setHomeLayout(layout: SettingsValues["homeLayout"]): void;
  setInputsHeadingVisible(visible: boolean): void;
  setLiveTvVisible(visible: boolean): void;
  setLocation(location: WeatherLocation | null): void;
  setLocationVisible(visible: boolean): void;
  setNetworkVisible(visible: boolean): void;
  setNumerals(numerals: "latn" | "arab"): void;
  setPerformanceMode(enabled: boolean): void;
  setSpeed(direction: number): void;
  setTempUnit(unit: TemperatureUnit): void;
  setTextSize(size: TextSize): void;
  setTheme(theme: Theme): void;
  setTimeFormat(format: TimeFormat | "none"): void;
  setTimeVisible(visible: boolean): void;
  setTimeZone(source: TimeZoneSource): void;
  setWeatherPhoto(enabled: boolean): void;
  setWeatherVisible(visible: boolean): void;
  toggleApp(id: string): void;
  toggleContinueApp(id: string): void;
  useSamsungHome(): void;
}
export interface ViewState {
  readonly colourPicker: ColourPickerDraft | null;
  readonly mounted: boolean;
  readonly open: boolean;
  readonly openedAt: number;
}
export interface SettingsEnvironment {
  actions: SettingsActions;
  bridge: SettingsBridge;
  categoryContent: RefObject<HTMLDivElement>;
  categoryMenu: RefObject<HTMLDivElement>;
  categoryScroll: RefObject<HTMLDivElement>;
  drawer: MutableStore<SettingsDrawerState>;
  inventory: SettingsInventory;
  navigation: Navigation;
  panes: Map<Category, HTMLElement>;
  root: RefObject<HTMLDivElement>;
  services: SettingsServices;
  settings: SettingsStore;
  updates: LauncherUpdateNotice;
  view: MutableStore<ViewState>;
}
export interface SettingsSectionProps {
  actions: SettingsActions;
  settings: SettingsSnapshot;
}
