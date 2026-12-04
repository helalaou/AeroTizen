import { useStore } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { zonedDate } from "../../../shared/time/zonedDate";
import { getClockTimeZone } from "../../../status/hooks/clockTimeZone";
import { useClockHour } from "../../../status/hooks/useClockHour";
import { formatDegrees, useWeather } from "../../../status/hooks/useWeather";
import type { HomeEnvironment } from "../../types";

import { getGreetingKey } from "./greetingKey";
import styles from "./HomeGreeting.module.css";

const SUN_EVENT_KEYS = { sunrise: "home.sunrise", sunset: "home.sunset" } as const;

export const HomeGreeting = ({ env }: { env: HomeEnvironment }) => {
  const { t } = useTranslation();
  const settings = useStore(env.settings);
  const weather = useWeather(env.status.weather);
  const timeZone = getClockTimeZone(settings.timeZone, weather.timeZone);
  const hour = useClockHour(env.status.time, timeZone);
  const sunTime = (timestamp: number) =>
    env.runtime.clock.formatTime(zonedDate(timestamp, timeZone), settings.timeFormat);
  return (
    <div class={styles.welcome}>
      <p class={styles.greeting} data-home-greeting>
        {t(getGreetingKey(hour))}
      </p>
      {weather.visible && (
        <p class={styles.line} data-home-day-weather>
          {weather.low !== null && weather.high !== null
            ? t("home.dayWeather", {
                condition: weather.condition,
                low: formatDegrees(weather.low),
                high: formatDegrees(weather.high),
              })
            : weather.condition}
        </p>
      )}
      {weather.visible && weather.nextSun !== null && weather.nextSunAt !== null && (
        <p class={styles.line} data-home-sun>
          {t(SUN_EVENT_KEYS[weather.nextSun], { time: sunTime(weather.nextSunAt) })}
        </p>
      )}
    </div>
  );
};
