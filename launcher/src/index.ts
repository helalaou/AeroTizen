import releaseKey from "../../tools/launcher-release-public-key.pem?raw";
import version from "../version.txt?raw";

import { bindLauncherKeys } from "./app/bindLauncherKeys";
import { bindSettingsBackHold } from "./app/bindSettingsBackHold";
import { createLauncherApp } from "./app/createLauncherApp";
import { createLauncherInputScopes } from "./app/createLauncherInputScopes";
import { launcherRuntime as runtime } from "./app/initializeLauncherRuntime";
import { mountToast } from "./app/mountToast";
import { mountUpdateNotice } from "./app/mountUpdateNotice";
import { startLauncherBoot } from "./app/startLauncherBoot";
import type { BackgroundState } from "./backgrounds/createBackgrounds";
import { mountBackgrounds } from "./backgrounds/mountBackgrounds";
import type { AppsService } from "./contracts/apps";
import type { BluetoothService } from "./contracts/bluetooth";
import type { ContinueWatchingService } from "./contracts/continueWatching";
import type { HomeWatcherService } from "./contracts/homeWatcher";
import type { InputsService } from "./contracts/inputs";
import type { ClockService } from "./contracts/launcher";
import type { NativeNavigation } from "./contracts/nativeNavigation";
import type { SettingsService } from "./contracts/preferences";
import type { NetworkService, WeatherService } from "./contracts/status";
import { createFireplaceKeyHandler } from "./fireplace/createFireplaceKeyHandler";
import { mountFireplace } from "./fireplace/mountFireplace";
import { mountHome } from "./home/index";
import { createInputPlaybackKeyHandler } from "./inputs/createInputPlaybackKeyHandler";
import { mountInputPlayback } from "./inputs/mountInputPlayback";
import { createAppsPlatform } from "./platform/tizen/createAppsPlatform";
import { createBluetoothPlatform } from "./platform/tizen/createBluetoothPlatform";
import { createClockPlatform } from "./platform/tizen/createClockPlatform";
import { createContinueWatchingPlatform } from "./platform/tizen/createContinueWatchingPlatform";
import { createDeviceInfoPlatform } from "./platform/tizen/createDeviceInfoPlatform";
import { createHomeWatcherPlatform } from "./platform/tizen/createHomeWatcherPlatform";
import { createInputsPlatform } from "./platform/tizen/createInputsPlatform";
import { createLauncherInstallPlatform } from "./platform/tizen/createLauncherInstallPlatform";
import { createNativeNavigation } from "./platform/tizen/createNativeNavigation";
import { createNetworkPlatform } from "./platform/tizen/createNetworkPlatform";
import { createSamsungContinueWatchingProvider } from "./platform/tizen/createSamsungContinueWatchingProvider";
import { createStremioContinueWatchingProvider } from "./platform/tizen/createStremioContinueWatchingProvider";
import { createWeatherPlatform } from "./platform/tizen/createWeatherPlatform";
import { defaultTemperatureUnit } from "./platform/tizen/defaultTemperatureUnit";
import { readTizenVersion } from "./platform/tizen/readTizenVersion";
import { createCinemetaArtworkLookup } from "./services/continueWatching/createCinemetaArtworkLookup";
import { createAppsService } from "./services/createAppsService";
import { createBluetoothService } from "./services/createBluetoothService";
import { createClockService } from "./services/createClockService";
import { createContinueWatchingService } from "./services/createContinueWatchingService";
import { createHomeWatcherService } from "./services/createHomeWatcherService";
import { createInputsService } from "./services/createInputsService";
import { createLauncherUpdates } from "./services/createLauncherUpdates";
import { createNetworkService } from "./services/createNetworkService";
import { createSettingsService } from "./services/createSettingsService";
import { createWeatherService } from "./services/createWeatherService";
import { createLauncherInstaller } from "./services/launcherInstall/createLauncherInstaller";
import { mountSettings } from "./settings/index";
import { appCatalog } from "./shared/apps/appCatalog";
import { createRecordStorage } from "./shared/createRecordStorage";
import { confirmFinishedUpdate, readFinishedUpdate } from "./shared/storedLauncher";

const createPlatform = <Platform>(create: () => Platform, override?: (platform: Platform) => Platform) => {
  const platform = create();
  return override?.(platform) ?? platform;
};

const backgroundHost = document.getElementById("background-root");
const home = document.getElementById("home-root");
const settingsHost = document.getElementById("settings-root");
const toastHost = document.getElementById("toast-root");
const weatherPhotoHost = document.getElementById("weather-photo-root");
const fireplaceHost = document.getElementById("fireplace-root");
const inputPlaybackHost = document.getElementById("input-playback-root");
const updateNoticeHost = document.getElementById("update-notice-root");
if (
  !backgroundHost ||
  !home ||
  !settingsHost ||
  !toastHost ||
  !weatherPhotoHost ||
  !fireplaceHost ||
  !inputPlaybackHost ||
  !updateNoticeHost
) {
  throw new Error("Launcher mount points are missing.");
}
const hotData = import.meta.hot
  ? (import.meta.hot.data as {
      backgrounds?: BackgroundState;
      apps?: AppsService;
      bluetooth?: BluetoothService;
      clock?: ClockService;
      continueWatching?: ContinueWatchingService;
      inputs?: InputsService;
      homewatch?: HomeWatcherService;
      nativeNavigation?: NativeNavigation;
      network?: NetworkService;
      preferences?: SettingsService;
      stopBoot?: () => void;
      weather?: WeatherService;
    })
  : undefined;
const homewatch =
  hotData?.homewatch ||
  createHomeWatcherService({
    appId: runtime.config.APP_ID,
    catalog: appCatalog,
    now: () => Date.now(),
    platform: createHomeWatcherPlatform(window),
    timers: window,
  });
runtime.homewatch = homewatch;
const nativeNavigation =
  hotData?.nativeNavigation ||
  createPlatform(() => createNativeNavigation(window), runtime.platforms?.nativeNavigation);
runtime.nativeNavigation = nativeNavigation;
runtime.homewatch = { ...runtime.homewatch, ...nativeNavigation.commands };
nativeNavigation.start();
const clock =
  hotData?.clock ||
  createClockService({
    platform: createClockPlatform(window, () => runtime.settings?.getSnapshot().numerals ?? "latn"),
    now: () => Date.now(),
    timers: window,
  });
runtime.clock = clock;
const settings =
  hotData?.preferences ||
  createSettingsService({
    defaults: runtime.config.DEFAULTS,
    storageKey: runtime.config.STORAGE_KEY,
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    speedRange: runtime.config.SPEED,
    locale: {
      timeFormat: clock.defaultTimeFormat,
      tempUnit: () =>
        defaultTemperatureUnit(navigator.languages?.length ? navigator.languages : [navigator.language], Intl),
    },
  });
runtime.settings = settings;
if (!hotData?.preferences) {
  settings.load();
}
const apps =
  hotData?.apps ||
  createAppsService({
    catalog: appCatalog,
    config: runtime.config,
    platform: createPlatform(() => createAppsPlatform(window), runtime.platforms?.apps),
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
  });
runtime.apps = apps;
const inputs =
  hotData?.inputs ||
  createInputsService({
    platform: createPlatform(() => createInputsPlatform(window), runtime.platforms?.inputs),
    settings,
    timers: window,
    translate: (key, values) => runtime.translate(key, values),
    toast: (message) => runtime.toast(message),
  });
runtime.inputs = inputs;
const network =
  hotData?.network ||
  createNetworkService({
    platform: createNetworkPlatform(window),
    settings,
    timers: window,
  });
runtime.network = network;
runtime.deviceInfo = createPlatform(() => createDeviceInfoPlatform(window), runtime.platforms?.deviceInfo);
runtime.bluetooth =
  hotData?.bluetooth ||
  createBluetoothService({
    platform: createPlatform(() => createBluetoothPlatform(window), runtime.platforms?.bluetooth),
    timers: window,
  });
const weather =
  hotData?.weather ||
  createWeatherService({
    platform: createWeatherPlatform(window),
    settings,
    clock,
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    now: () => Date.now(),
    timers: window,
  });
runtime.weather = weather;
const continueWatching =
  hotData?.continueWatching ||
  runtime.continueWatching ||
  createContinueWatchingService({
    apps: runtime.apps,
    artwork: createCinemetaArtworkLookup({
      createRequest: () => new XMLHttpRequest(),
      excludedSourceIds: new Set(
        appCatalog.apps.find(({ key }) => key === "youtube")?.variants.map(({ appId }) => appId),
      ),
      storage: {
        getItem: (key) => localStorage.getItem(key),
        setItem: (key, value) => localStorage.setItem(key, value),
      },
      timers: window,
    }),
    clock,
    elapsed: () => performance.now(),
    now: () => Date.now(),
    platform: createContinueWatchingPlatform(window),
    providers: [
      createStremioContinueWatchingProvider({
        catalog: appCatalog,
        runtime,
        createRequest: () => new XMLHttpRequest(),
        timers: window,
      }),
      createSamsungContinueWatchingProvider({
        catalog: appCatalog,
        runtime,
        createRequest: () => new XMLHttpRequest(),
        now: () => Date.now(),
      }),
    ],
    settings,
    timers: window,
  });
runtime.continueWatching = continueWatching;
const backgrounds = mountBackgrounds(
  backgroundHost,
  weatherPhotoHost,
  runtime,
  weather,
  hotData && hotData.backgrounds,
);
window.Backgrounds = backgrounds.bridge;
const platform = { backgrounds: backgrounds.bridge, previewBackground: backgrounds.previewBackground };
const toast = mountToast(toastHost);
const fireplace = mountFireplace(fireplaceHost, (key, values) => runtime.translate(key, values));
const previousFireplace = window.Fireplace;
window.Fireplace = fireplace.bridge;
const previousCommands = {
  applyBackground: runtime.applyBackground,
  toast: runtime.toast,
  hideToast: runtime.hideToast,
};
Object.assign(runtime, toast.bridge, { applyBackground: backgrounds.apply });
const updateNotice = mountUpdateNotice(updateNoticeHost, {
  translate: (key, values) => runtime.translate(key, values),
  onDismiss: () => {
    runtime.homeScreen?.focus();
    try {
      confirmFinishedUpdate(createRecordStorage(window));
    } catch {
      // Without free storage, the notice shows again at the next start.
    }
  },
});
const showFinishedUpdate = () => {
  try {
    const update = readFinishedUpdate(createRecordStorage(window), location.href.split(/[?#]/)[0]);
    if (update) {
      updateNotice.show(update);
    }
  } catch {
    // Home must open even if the TV can't read its update storage.
  }
};
const disposeInputPlayback = mountInputPlayback(inputPlaybackHost, {
  inputs,
  applyBackground: backgrounds.apply,
  suspendBackground: backgrounds.bridge.suspend,
});
const dispose = () => {
  disposeInputPlayback();
  updateNotice.dispose();
  Object.assign(runtime, previousCommands);
  window.Fireplace = previousFireplace;
  fireplace.dispose();
  toast.dispose();
  backgrounds.dispose();
};

const launcherVersion = version.trim();
const createInstaller = () => {
  try {
    const platform = createLauncherInstallPlatform(window, releaseKey);
    return platform && createLauncherInstaller(platform, launcherVersion);
  } catch {
    // Home must open even if the TV can't read its update storage. Settings then shows the computer command.
    return null;
  }
};
let disposeApp: (() => void) | undefined;
let unbindKeys: (() => void) | undefined;
try {
  const app = createLauncherApp(
    runtime,
    platform,
    { home, settings: settingsHost },
    {
      home: (...args) => mountHome(...args, backgrounds.setCinemaBackdropVisible),
      settings: mountSettings,
    },
    createLauncherUpdates(launcherVersion, createInstaller(), readTizenVersion(runtime.tizen)),
    settings,
  );
  disposeApp = app.dispose;
  const inputScopes = createLauncherInputScopes({
    fireplace: createFireplaceKeyHandler(runtime.config.KEY, fireplace.bridge),
    home: app.home,
    inputs: createInputPlaybackKeyHandler(runtime.config.KEY, inputs),
    settings: app.settings,
    updateNotice,
  });
  const unbindBackHold = bindSettingsBackHold({
    document,
    holdMs: runtime.config.LONG_PRESS_MS,
    keys: runtime.config.KEY,
    scopes: inputScopes,
    settings: app.settings,
  });
  const unbindLauncherKeys = bindLauncherKeys(document, runtime.config.KEY, inputScopes);
  unbindKeys = () => {
    unbindBackHold();
    unbindLauncherKeys();
  };
  const stopBoot = hotData?.stopBoot ?? startLauncherBoot(window, runtime, window.AeroStartup);
  window.AeroHandover?.confirmStart();
  showFinishedUpdate();
  if (import.meta.hot && hotData) {
    if (hotData.backgrounds) {
      runtime.applyBackground();
    }
    import.meta.hot.accept();
    import.meta.hot.prune(stopBoot);
    import.meta.hot.dispose(() => {
      hotData.backgrounds = backgrounds.getState();
      hotData.apps = apps;
      hotData.inputs = inputs;
      hotData.homewatch = homewatch;
      hotData.nativeNavigation = nativeNavigation;
      hotData.clock = clock;
      hotData.preferences = settings;
      hotData.network = network;
      hotData.bluetooth = runtime.bluetooth;
      hotData.weather = weather;
      hotData.continueWatching = continueWatching;
      hotData.stopBoot = stopBoot;
      unbindKeys?.();
      app.dispose();
      dispose();
    });
  }
} catch (error) {
  unbindKeys?.();
  disposeApp?.();
  dispose();
  throw error;
}
