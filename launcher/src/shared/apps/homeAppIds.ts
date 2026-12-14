import type { InstalledApp } from "../../contracts/launcher";

export const LIVE_TV_HOME_ID = "__live-tv";

export const visibleHomeAppIds = (
  home: readonly string[],
  apps: readonly InstalledApp[],
  ready: boolean,
  fireplaceId: string,
) => home.filter((id) => id === LIVE_TV_HOME_ID || id === fireplaceId || !ready || apps.some((app) => app.id === id));
