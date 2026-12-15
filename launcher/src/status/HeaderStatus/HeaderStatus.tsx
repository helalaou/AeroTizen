import type { ClockService } from "../../contracts/launcher";
import type { SettingsStore } from "../../contracts/preferences";
import type { StatusStores } from "../../contracts/status";
import { useStore } from "../../shared/hooks/useStore";
import { isDateVisible } from "../../shared/time/clockVisibility";
import { Clock } from "../Clock/Clock";
import { getClockTimeZone } from "../hooks/clockTimeZone";
import { useClock } from "../hooks/useClock";
import { useWeather } from "../hooks/useWeather";
import { WeatherStatus } from "../WeatherStatus/WeatherStatus";

import styles from "./HeaderStatus.module.css";

export const HeaderStatus = ({
  settings: store,
  status,
  clock,
}: {
  settings: SettingsStore;
  status: StatusStores;
  clock: ClockService;
}) => {
  const settings = useStore(store);
  const weather = useWeather(status.weather);
  const value = useClock(status.time, clock, settings, getClockTimeZone(settings.timeZone, weather.timeZone));
  const layout = settings.clockLayout === "custom" ? settings.aeroClockStyle : "compact";
  return (
    <div class={styles.status} data-header-status data-expanded={layout !== "compact" ? "true" : "false"}>
      <Clock layout={layout} settings={settings} clock={clock} value={value}>
        <WeatherStatus
          layout={layout}
          only={!settings.showTime && !isDateVisible(settings)}
          weather={weather}
          showWeather={settings.showWeather}
          showLocation={settings.weatherShowLocation}
        />
      </Clock>
    </div>
  );
};
