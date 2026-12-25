import type { AppPresentation, InstalledApp } from "../contracts/launcher";
import type { ArtworkEnvironment } from "../shared/apps/appArtwork";
import { describeApp as describeInstalledApp } from "../shared/apps/appPresentation";

const INLINE_PNG_PREFIX = "data:image/png;base64,";

export const describeApp = (app: InstalledApp, environment: ArtworkEnvironment): AppPresentation => {
  const presentation = describeInstalledApp(app, environment);
  const icon = presentation.appIcon;
  if (environment.tv || !icon?.startsWith(INLINE_PNG_PREFIX)) {
    return presentation;
  }
  return { ...presentation, artwork: [icon], appIcon: "" };
};
