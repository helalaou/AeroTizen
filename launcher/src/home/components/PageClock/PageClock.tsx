import type { SettingsSnapshot } from "../../../contracts/preferences";
import { isDateVisible } from "../../../shared/time/clockVisibility";
import { Clock } from "../../../status/Clock/Clock";
import { getClockTimeZone } from "../../../status/hooks/clockTimeZone";
import { useClock } from "../../../status/hooks/useClock";
import { useWeather } from "../../../status/hooks/useWeather";
import { WeatherStatus } from "../../../status/WeatherStatus/WeatherStatus";
import type { HomeEnvironment } from "../../types";

import styles from "./PageClock.module.css";

export const PageClock = ({
  env,
  settings,
  className,
}: {
  env: HomeEnvironment;
  settings: SettingsSnapshot;
  className: string;
}) => {
  const weather = useWeather(env.status.weather);
  const value = useClock(
    env.status.time,
    env.runtime.clock,
    settings,
    getClockTimeZone(settings.timeZone, weather.timeZone),
  );
  const style = settings.aeroClockStyle;
  return (
    <div class={styles.clock + " " + className} data-page-clock>
      <Clock layout={style} settings={settings} clock={env.runtime.clock} value={value}>
        <WeatherStatus
          layout={style}
          only={!settings.showTime && !isDateVisible(settings)}
          weather={weather}
          showWeather={settings.showWeather}
          showLocation={settings.weatherShowLocation}
        />
      </Clock>
    </div>
  );
};
