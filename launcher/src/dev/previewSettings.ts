import type { ContinueSource } from "../contracts/launcher";
import type { SettingsValues, Theme } from "../contracts/preferences";
import type { SettingsServiceOptions } from "../services/createSettingsService";
import { HOME_LAYOUT_IDS } from "../shared/homeLayout";

type PreviewSettings = Partial<
  Pick<
    SettingsValues,
    | "continueWatching"
    | "continueWatchingApps"
    | "continueWatchingCoverArt"
    | "homeLayout"
    | "showContinueWatchingHeading"
    | "theme"
  >
>;

const THEME_IDS = [
  "classic",
  "glass",
  "pop",
  "frost",
  "gloss",
  "amethyst",
  "mint",
  "halo",
  "retro",
] as const satisfies readonly Theme[];
const ALL_SOURCES = "all";

const readToggle = (value: string | null) => {
  if (value === "1" || value === "true") {
    return true;
  }
  if (value === "0" || value === "false") {
    return false;
  }
};

const sourceSlug = (name: string) => name.toLowerCase().trim().replace(/\+/g, " plus").replace(/\s+/g, "-");

const readSources = (value: string | null, sources: readonly Pick<ContinueSource, "id" | "name">[]) => {
  if (value === null) {
    return;
  }
  const selection = value.trim().toLowerCase();
  if (!selection) {
    return [];
  }
  if (selection === ALL_SOURCES) {
    return sources.map((source) => source.id);
  }
  const slugs = new Set(selection.split(",").map(sourceSlug));
  const ids = sources.filter((source) => slugs.has(sourceSlug(source.name))).map((source) => source.id);
  return ids.length ? ids : undefined;
};

export const readPreviewSettings = (
  search: string,
  sources: readonly Pick<ContinueSource, "id" | "name">[],
): PreviewSettings => {
  const query = new URLSearchParams(search);
  const theme = THEME_IDS.find((id) => id === query.get("theme"));
  const homeLayout = HOME_LAYOUT_IDS.find((id) => id === query.get("layout"));
  const continueWatching = readToggle(query.get("continueWatching"));
  const continueWatchingCoverArt = readToggle(query.get("coverArt"));
  const showContinueWatchingHeading = readToggle(query.get("continueWatchingHeading"));
  const continueWatchingApps = readSources(query.get("continueWatchingApps"), sources);
  return {
    ...(theme ? { theme } : {}),
    ...(homeLayout ? { homeLayout } : {}),
    ...(continueWatching !== undefined ? { continueWatching } : {}),
    ...(continueWatchingCoverArt !== undefined ? { continueWatchingCoverArt } : {}),
    ...(showContinueWatchingHeading !== undefined ? { showContinueWatchingHeading } : {}),
    ...(continueWatchingApps ? { continueWatchingApps } : {}),
  };
};

const readSavedSettings = ({ storage, storageKey }: SettingsServiceOptions) => {
  try {
    const value: unknown = JSON.parse(storage.getItem(storageKey) ?? "null");
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value;
    }
  } catch {
    // The visit can still use the preset when stored settings are unavailable.
  }
  return {};
};

export const withPreviewSettings = (
  options: SettingsServiceOptions,
  preset: PreviewSettings,
): SettingsServiceOptions => {
  if (Object.keys(preset).length === 0) {
    return options;
  }
  let visitSettings = JSON.stringify({ ...readSavedSettings(options), ...preset });
  return {
    ...options,
    storage: {
      getItem: () => visitSettings,
      setItem: (_key, value) => {
        visitSettings = value;
      },
    },
  };
};
