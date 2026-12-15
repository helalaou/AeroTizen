import type { InstalledApp } from "../../../contracts/launcher";
import type { SettingsSnapshot } from "../../../contracts/preferences";
import { getAppGridColumns } from "../../../shared/apps/appCardSizes";
import { LIVE_TV_HOME_ID } from "../../../shared/apps/homeAppIds";
import { usesHomeAppRail } from "../../../shared/homeLayout";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import type { HomeEnvironment, Page } from "../../types";
import { AppCard } from "../AppCard";
import { AppStoreCard } from "../AppStoreCard/AppStoreCard";
import { FireplaceCard } from "../FireplaceCard/FireplaceCard";
import { HorizontalScroller } from "../HorizontalScroller/HorizontalScroller";
import { LiveTvCard } from "../LiveTvCard/LiveTvCard";

import styles from "./AppGrid.module.css";

export const AppGrid = ({
  env,
  ids,
  apps,
  settings,
  page,
  shown,
  active,
  label,
}: {
  env: HomeEnvironment;
  ids: readonly string[];
  apps: readonly InstalledApp[];
  settings: SettingsSnapshot;
  page: Page;
  shown: boolean;
  active: boolean;
  label: string;
}) => {
  const appOffset = useStoreSelector(env.state, (state) => state.appOffset);
  const scroll = page === "home" && usesHomeAppRail(settings);
  return (
    <HorizontalScroller
      id={shown ? "grid" : page + "-grid-parked"}
      label={label}
      enabled={scroll}
      visible={shown}
      trackClass={styles.grid}
      trackData={{
        "data-app-grid": "",
        "data-columns": getAppGridColumns(settings.homeCardColumns, page),
        "data-page": page,
        "data-expanded": settings.clockLayout === "custom" ? "true" : "false",
        "data-scroll": scroll ? "true" : "false",
      }}
      trackRef={page === "home" ? env.appItems : undefined}
      viewportRef={page === "home" ? env.appViewport : undefined}
      offset={appOffset}
      onOffsetChange={(offset) => env.state.set({ ...env.state.getSnapshot(), appOffset: offset })}
    >
      {page === "apps" && <AppStoreCard env={env} registered={shown} />}
      {ids.map((id) => {
        if (id === env.runtime.config.FIREPLACE_ID) {
          return <FireplaceCard key={id} env={env} registered={shown} />;
        }
        if (id === LIVE_TV_HOME_ID) {
          return <LiveTvCard key={id} env={env} registered={active && shown} />;
        }
        const app = apps.find((app) => app.id === id) || { id, name: id, icon: "" };
        return (
          <AppCard
            key={id}
            env={env}
            app={app}
            active={active && shown}
            onHome={page === "apps" ? settings.home.includes(id) : undefined}
          />
        );
      })}
    </HorizontalScroller>
  );
};
