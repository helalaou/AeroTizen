import type { SettingsSnapshot } from "../../contracts/preferences";
import { getHomeLayout } from "../../shared/homeLayout";
import type { Page } from "../types";

export const clockInPage = (settings: Pick<SettingsSnapshot, "homeLayout" | "clockLayout">, page: Page) =>
  page === "home" && getHomeLayout(settings.homeLayout).clock === "pageWhenCustom" && settings.clockLayout === "custom";
