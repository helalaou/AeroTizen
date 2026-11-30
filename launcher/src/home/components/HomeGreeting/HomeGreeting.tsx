import { useStore } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { getClockTimeZone } from "../../../status/hooks/clockTimeZone";
import { useClockHour } from "../../../status/hooks/useClockHour";
import { useWeather } from "../../../status/hooks/useWeather";
import type { HomeEnvironment } from "../../types";

import { getGreetingKey } from "./greetingKey";
import styles from "./HomeGreeting.module.css";

export const HomeGreeting = ({ env }: { env: HomeEnvironment }) => {
  const { t } = useTranslation();
  const settings = useStore(env.settings);
  const weather = useWeather(env.status.weather);
  const hour = useClockHour(env.status.time, getClockTimeZone(settings.timeZone, weather.timeZone));
  return (
    <p class={styles.greeting} data-home-greeting>
      {t(getGreetingKey(hour))}
    </p>
  );
};
