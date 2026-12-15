import { Play } from "lucide-preact";
import type { ComponentChildren } from "preact";

import type { ContinueItem } from "../../../contracts/launcher";
import { useStore } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import type { HomeEnvironment } from "../../types";
import { ContinueWatchingSourceBadge } from "../ContinueWatchingSourceBadge/ContinueWatchingSourceBadge";

import styles from "./ProgrammeStage.module.css";
import { useCrossfade } from "./useCrossfade";
import { useFocusedProgramme } from "./useFocusedProgramme";
import { useProgrammePicture } from "./useProgrammePicture";

export const ProgrammeStage = ({
  className = "",
  env,
  idle,
  items,
  text = true,
}: {
  className?: string;
  env: HomeEnvironment;
  idle?: ComponentChildren;
  items: readonly ContinueItem[];
  text?: boolean;
}) => {
  const { t } = useTranslation();
  const pictureInBackground = useStore(env.settings).continueWatchingBackdrop;
  const item = useFocusedProgramme(env, items, !pictureInBackground);
  const { fail, src } = useProgrammePicture(env, pictureInBackground ? undefined : item);
  const { current, faded, failed, layers, loaded } = useCrossfade(pictureInBackground ? undefined : src);
  const episode =
    item && item.season > 0 && item.episode > 0
      ? t("continue.episode", { season: item.season, episode: item.episode })
      : "";
  const progress = item && item.duration > 0 ? Math.min(100, (item.playback / item.duration) * 100) : 0;
  return (
    <div
      class={styles.stage + " " + className}
      data-programme-stage
      data-idle={item ? "false" : "true"}
      data-in-background={pictureInBackground ? "true" : "false"}
      data-picture={current ? "true" : "false"}
      aria-hidden={item ? "true" : undefined}
    >
      {layers.map((url) => (
        <img
          key={url}
          class={styles.art}
          data-visible={url === current ? "true" : "false"}
          src={url}
          decoding="async"
          alt=""
          onLoad={(event) => {
            event.currentTarget.getBoundingClientRect();
            loaded(url);
          }}
          onError={() => {
            failed(url);
            fail(url);
          }}
          onTransitionEnd={(event) => {
            if (event.propertyName === "opacity") {
              faded(url);
            }
          }}
        />
      ))}
      {item ? (
        <>
          <div class={styles.shade} />
          <div class={styles.badge}>
            <ContinueWatchingSourceBadge env={env} item={item} placement="inline" />
          </div>
          {text ? (
            <div class={styles.text}>
              <div class={styles.kicker}>{t("home.continueWatching")}</div>
              <div class={styles.title}>{item.title}</div>
              <div class={styles.meta}>{episode ? episode + " · " + item.sourceName : item.sourceName}</div>
              {progress > 0 ? (
                <div class={styles.progress}>
                  <div class={styles.progressFill} style={{ width: progress + "%" }} />
                </div>
              ) : null}
              <div class={styles.resume}>
                <Icon icon={Play} />
                <span>{t("home.continue")}</span>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div class={styles.idle}>{idle}</div>
      )}
    </div>
  );
};
