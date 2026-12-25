import { memo } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";

import type { ContinueItem } from "../../../contracts/launcher";
import { cardArtwork } from "../../../shared/continueWatchingArtwork";
import { getContinueProgress } from "../../../shared/continueWatchingProgress";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import text from "../../../shared/styles/text.module.css";
import type { HomeEnvironment } from "../../types";
import { ContinueWatchingSourceBadge } from "../ContinueWatchingSourceBadge/ContinueWatchingSourceBadge";
import { HomeControl } from "../HomeControl/HomeControl";

import styles from "./ContinueWatchingCard.module.css";
import { BLUR_HEIGHT, BLUR_WIDTH, drawBlurredArtwork } from "./drawBlurredArtwork";
import { observeArtworkVisibility } from "./observeArtworkVisibility";

export type ContinueCardDetails = "below" | "overlay";

interface Props {
  coverArt?: boolean;
  details?: ContinueCardDetails;
  env: HomeEnvironment;
  item: ContinueItem;
  visible?: boolean;
}

const ContinueProgress = ({ progress }: { progress: number }) => (
  <div
    class={styles.progress}
    data-continue-part="progress"
    data-empty={progress > 0 ? "false" : "true"}
    aria-hidden="true"
  >
    {progress > 0 && (
      <div class={styles.progressFill} data-continue-part="progress-fill" style={{ width: progress + "%" }} />
    )}
  </div>
);

export const ContinueWatchingCard = memo(
  ({ coverArt = false, details = "below", env, item, visible = true }: Props) => {
    const { t } = useTranslation();
    const episode =
      item.season > 0 && item.episode > 0 ? t("continue.episode", { season: item.season, episode: item.episode }) : "";
    const artworkNode = useRef<HTMLDivElement>(null);
    const blurNode = useRef<HTMLCanvasElement>(null);
    const service = env.runtime.continueWatching;
    const [resolvedPoster, setResolvedPoster] = useState<{ item: ContinueItem; url?: string }>();
    const watchPoster = coverArt && visible ? service?.watchPoster : undefined;
    useEffect(() => {
      const node = artworkNode.current;
      if (!node || !watchPoster) {
        setResolvedPoster(undefined);
        return;
      }
      let stop: (() => void) | undefined;
      let resolved = false;
      const unobserve = observeArtworkVisibility(node, (inView) => {
        if (!inView) {
          stop?.();
          stop = undefined;
        } else if (!resolved && !stop) {
          stop = watchPoster(item, (result) => {
            if (result.status === "ready") {
              resolved = true;
              setResolvedPoster({ item, url: result.url });
            }
          });
        }
      });
      return () => {
        unobserve();
        stop?.();
      };
    }, [item, watchPoster]);

    const poster = resolvedPoster?.item === item ? resolvedPoster : undefined;
    const cover = useArtwork({ src: coverArt ? poster?.url : undefined, fit: "cover" });
    const [thumbnail, background, sourcePoster] = cardArtwork(item);
    const source = [useArtwork(thumbnail), useArtwork(background), useArtwork(sourcePoster)].find(({ src }) => src);
    const artwork = cover.src ? cover : source;
    const awaitingPoster = watchPoster && !poster;
    const missingPoster = poster && !cover.src;
    const progress = getContinueProgress(item);
    return (
      <HomeControl
        env={env}
        controlKey={"continue:" + item.key}
        dataKey={item.key}
        className={styles.card}
        title={
          episode
            ? t("continue.episodeTitle", { title: item.title, episode, source: item.sourceName })
            : t("continue.itemTitle", { title: item.title, source: item.sourceName })
        }
      >
        <div class={styles.artwork} data-continue-part="artwork" data-details={details} ref={artworkNode}>
          {missingPoster && artwork?.src && (
            <canvas
              class={styles.blur}
              data-continue-part="blur"
              ref={blurNode}
              width={BLUR_WIDTH}
              height={BLUR_HEIGHT}
              aria-hidden="true"
            />
          )}
          {!awaitingPoster && artwork?.src && (
            <img
              key={artwork.src}
              class={styles.image}
              data-continue-part="image"
              data-fit={coverArt && !cover.src ? "contain" : artwork.fit}
              alt=""
              src={artwork.src}
              onLoad={({ currentTarget }) => drawBlurredArtwork(blurNode.current, currentTarget)}
              onError={artwork.onError}
            />
          )}
          {details === "below" && <ContinueWatchingSourceBadge env={env} item={item} />}
          {details === "overlay" && (
            <div
              class={styles.overlay}
              data-continue-part="overlay"
              data-titled={coverArt ? "false" : "true"}
              aria-hidden="true"
            >
              {!coverArt && (
                <div class={styles.overlayTitle + " " + text.truncate} data-continue-part="title" dir="auto">
                  {item.title}
                </div>
              )}
              <ContinueProgress progress={progress} />
            </div>
          )}
        </div>
        {details === "below" && !coverArt && (
          <>
            <ContinueProgress progress={progress} />
            <div class={styles.label} data-continue-part="label">
              <div class={styles.details}>
                <div
                  class={styles.title + (episode ? " " + text.truncate : "")}
                  data-continue-part="title"
                  dir="auto"
                  data-single-line={episode ? "true" : undefined}
                >
                  {item.title}
                </div>
                {episode ? (
                  <div class={styles.episode} data-continue-part="episode">
                    {episode}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}
      </HomeControl>
    );
  },
);

// Artwork errors are local to each keyed feed item; changing its URL permits retry.
const useArtwork = ({ src, fit }: ReturnType<typeof cardArtwork>[number]) => {
  const [failed, setFailed] = useState<string | undefined>();
  return { src: src === failed ? undefined : src, fit, onError: () => setFailed(src) };
};
