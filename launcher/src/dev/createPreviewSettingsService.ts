import type { SettingsServiceOptions } from "../services/createSettingsService";
import { createSettingsService as createLauncherSettingsService } from "../services/createSettingsService";

import { previewContinueSources } from "./createPreviewContinueWatching";
import { readPreviewSettings, withPreviewSettings } from "./previewSettings";

export const createSettingsService = (options: SettingsServiceOptions) => {
  if (typeof window === "undefined" || "tizen" in window) {
    return createLauncherSettingsService(options);
  }
  const preset = readPreviewSettings(window.location.search, previewContinueSources);
  return createLauncherSettingsService(withPreviewSettings(options, preset));
};
