import type { InstalledApp } from "../../contracts/launcher";

import { appCatalog } from "./appCatalog";

const ICON_CACHE_ROOT = "/opt/share/webappservice/apps_icon/";
const ICON_CACHE_PATH = new RegExp("^" + ICON_CACHE_ROOT + "(?:all|FirstScreen)/(\\d+)/");
const STORE_ID = /^\d+$/;
const ICON_CANDIDATES = [
  { directory: "all", sizePx: 304 },
  { directory: "FirstScreen", sizePx: 250 },
] as const;

// An installed app's own icon fills the tile when it is square and sharp enough to scale up to the tile.
// Smaller or non-square icons stay compact (icon and name) until they can be cropped.
export const FULL_ICON_MIN_PX = 160;
const FULL_ICON_MAX_SKEW = 0.05;

export const isFullIconSize = (width: number, height: number) =>
  width >= FULL_ICON_MIN_PX &&
  height >= FULL_ICON_MIN_PX &&
  Math.abs(width - height) <= Math.max(width, height) * FULL_ICON_MAX_SKEW;

// A wide icon (16:9 and similar) is shown whole across the tile, with its top and bottom rows
// continued above and below it so the tile is filled without cropping the picture.
const WIDE_ICON_MIN_HEIGHT_PX = 80;
const WIDE_ICON_MAX_RATIO = 2.4;

export const isWideIconSize = (width: number, height: number) =>
  width >= FULL_ICON_MIN_PX &&
  height >= WIDE_ICON_MIN_HEIGHT_PX &&
  width > height * (1 + FULL_ICON_MAX_SKEW) &&
  width <= height * WIDE_ICON_MAX_RATIO;

export interface ArtworkEnvironment {
  readonly tv: boolean;
}

export const packageIcon = (app: Pick<InstalledApp, "icon">) =>
  typeof app.icon === "string" && !ICON_CACHE_PATH.test(app.icon) ? app.icon : "";

export const artworkSources = (app: InstalledApp, { tv }: ArtworkEnvironment): readonly string[] => {
  if (!tv) {
    return [];
  }
  const cachedStoreId = (app.icon || "").match(ICON_CACHE_PATH)?.[1];
  const storeId = app.storeId || cachedStoreId || (STORE_ID.test(app.id) ? app.id : appCatalog.artworkStoreId(app));
  const sources =
    storeId && STORE_ID.test(storeId)
      ? ICON_CANDIDATES.map(
          ({ directory, sizePx }) => ICON_CACHE_ROOT + directory + "/" + storeId + "/" + sizePx + "x" + sizePx + ".png",
        )
      : [];
  if (typeof app.icon === "string" && app.icon && !sources.includes(app.icon)) {
    sources.push(app.icon);
  }
  return sources;
};
