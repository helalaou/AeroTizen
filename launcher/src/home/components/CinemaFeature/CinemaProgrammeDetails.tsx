import { useLayoutEffect, useRef } from "preact/hooks";

import type { ContinueItem } from "../../../contracts/launcher";
import { getContinueProgress } from "../../../shared/continueWatchingProgress";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import type { HomeEnvironment } from "../../types";

import styles from "./CinemaFeature.module.css";
import { positionCinemaDetails } from "./positionCinemaDetails";

export const CinemaProgrammeDetails = ({ env, item }: { env: HomeEnvironment; item: ContinueItem }) => {
  const { t } = useTranslation();
  const details = useRef<HTMLDivElement>(null);
  const progress = getContinueProgress(item);
  useLayoutEffect(() => {
    if (details.current && env.continueItems.current && env.viewport.current) {
      return positionCinemaDetails(details.current, env.continueItems.current, env.viewport.current);
    }
  }, [env]);
  return (
    <div class={styles.details} data-cinema-feature ref={details}>
      <h1 class={styles.title} dir="auto">
        {item.title}
      </h1>
      <div class={styles.meta}>
        {item.season > 0 && item.episode > 0 && (
          <span class={styles.episode} data-continue-part="episode">
            {t("continue.episode", { season: item.season, episode: item.episode })}
          </span>
        )}
        <span
          class={styles.sourceName}
          data-continue-part="source-name"
          data-align={progress > 0 ? "bar-end" : "start"}
        >
          {item.sourceName}
        </span>
      </div>
      {progress > 0 && (
        <div class={styles.progress}>
          <div class={styles.progressFill} data-continue-part="progress-fill" style={{ width: progress + "%" }} />
        </div>
      )}
    </div>
  );
};
