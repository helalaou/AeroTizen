import type { ContinueItem } from "../../contracts/launcher";
import { useStore } from "../../shared/hooks/useStore";
import { useTranslation } from "../../shared/i18n/useTranslation";
import type { HomeEnvironment } from "../types";

import { type ContinueCardDetails, ContinueWatchingCard } from "./ContinueWatchingCard/ContinueWatchingCard";
import { HorizontalScroller } from "./HorizontalScroller/HorizontalScroller";

export const ContinueScroller = ({
  coverArt,
  details,
  env,
  items,
  trackClass,
}: {
  coverArt: boolean;
  details: ContinueCardDetails;
  env: HomeEnvironment;
  items: readonly ContinueItem[];
  trackClass: string;
}) => {
  const { t } = useTranslation();
  const { continueOffset } = useStore(env.state);
  return (
    <HorizontalScroller
      id="continue-items"
      label={t("home.continueWatching")}
      trackClass={trackClass}
      trackData={{ "data-cover-art": coverArt ? "true" : "false" }}
      trackRef={env.continueItems}
      viewportRef={env.continueViewport}
      offset={continueOffset}
      onOffsetChange={(offset) => env.state.set({ ...env.state.getSnapshot(), continueOffset: offset })}
    >
      {items.map((item) => (
        <ContinueWatchingCard key={item.key} env={env} item={item} details={details} coverArt={coverArt} />
      ))}
    </HorizontalScroller>
  );
};
