import { useMemo } from "preact/hooks";

import { useStore } from "../shared/hooks/useStore";
import { isDateVisible } from "../shared/time/clockVisibility";

import { useSettingsEnvironment } from "./hooks/useSettingsEnvironment";
import { SettingsDrawer } from "./layout/SettingsDrawer/SettingsDrawer";
import { AboutSettings } from "./sections/AboutSettings/AboutSettings";
import { AppearanceSettings } from "./sections/AppearanceSettings";
import { HomeAppsSettings } from "./sections/apps/HomeAppsSettings/HomeAppsSettings";
import { ColourPicker } from "./sections/backgrounds/ColourPicker/ColourPicker";
import { BackgroundSettings } from "./sections/BackgroundSettings/BackgroundSettings";
import { BluetoothSettings } from "./sections/BluetoothSettings/BluetoothSettings";
import { ClockSettings } from "./sections/ClockSettings";
import { ContinueWatchingSettings } from "./sections/ContinueWatchingSettings/ContinueWatchingSettings";
import { InputSettings } from "./sections/inputs/InputSettings";
import { LanguageSettings } from "./sections/LanguageSettings";
import { TvInfoSettings } from "./sections/TvInfoSettings/TvInfoSettings";
import { WeatherSettings } from "./sections/weather/WeatherSettings/WeatherSettings";

export const SettingsContent = ({ active, openedAt }: { active: boolean; openedAt: number }) => {
  const { settings: store, inventory, services, actions, view } = useSettingsEnvironment();
  const { colourPicker } = useStore(view);
  const settings = useStore(store);
  const { apps, inputs, continueSources, continueMessage } = useStore(inventory);
  const webGL = useStore(services.backgroundWebGL);
  const animated = services.backgrounds.some(
    (background) =>
      background.id === settings.background &&
      Boolean(background.anim) &&
      (!background.requiresWebGL || webGL !== false),
  );
  const locationLabel = settings.weatherLocation?.label || settings.weatherLocation?.name;
  const homeApps = useMemo(
    () => (
      <HomeAppsSettings
        home={settings.home}
        apps={apps}
        actions={actions}
        active={active}
        describeApp={services.describeApp}
        fireplaceId={services.config.FIREPLACE_ID}
      />
    ),
    [settings.home, apps, actions, active, services],
  );
  return (
    <>
      <div hidden={Boolean(colourPicker)}>
        <SettingsDrawer
          open={active}
          layout={{
            apps,
            inputs,
            continueSources,
            continueMessage,
            continueEnabled: settings.continueWatching,
            animated,
            locationLabel,
            weatherEnabled: settings.showWeather,
            timeEnabled: settings.showTime,
            dateEnabled: isDateVisible(settings),
            hdmiExceptionsEnabled: settings.hideDisconnectedHdmi,
            homeLayout: settings.homeLayout,
          }}
          panes={{
            appearance: <AppearanceSettings settings={settings} actions={actions} />,
            apps: (
              <>
                {homeApps}
                <ContinueWatchingSettings
                  settings={settings}
                  actions={actions}
                  sources={continueSources}
                  message={continueMessage}
                  active={active}
                  describeApp={services.describeApp}
                />
              </>
            ),
            wallpaper: (
              <BackgroundSettings
                settings={settings}
                actions={actions}
                config={services.config}
                backgrounds={services.backgrounds}
                webGL={webGL}
              />
            ),
            status: <ClockSettings settings={settings} actions={actions} clock={services.clock} openedAt={openedAt} />,
            weather: <WeatherSettings settings={settings} actions={actions} active={active} />,
            sources: <InputSettings settings={settings} actions={actions} inputs={inputs} />,
            bluetooth: <BluetoothSettings active={active} />,
            language: <LanguageSettings language={settings.language} />,
            tv: <TvInfoSettings active={active} />,
            about: <AboutSettings active={active} />,
          }}
        />
      </div>
      {active && colourPicker ? <ColourPicker draft={colourPicker} /> : null}
    </>
  );
};
