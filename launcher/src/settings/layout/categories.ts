import {
  AppWindow,
  Bluetooth,
  Cable,
  Clock,
  CloudSun,
  Image,
  Info,
  Languages,
  LayoutDashboard,
  Tv,
} from "lucide-preact";

import { FIXED_NAMES } from "../../shared/fixedNames";
import type { MessageKey } from "../../shared/i18n/catalogues";

export const categories = [
  { id: "appearance", title: "settings.appearance.title", hint: "settings.appearance.hint", icon: LayoutDashboard },
  { id: "apps", title: "settings.apps.title", hint: "settings.apps.hint", icon: AppWindow },
  { id: "wallpaper", title: "settings.wallpaper.title", hint: "settings.wallpaper.hint", icon: Image },
  { id: "status", title: "settings.status.title", hint: "settings.status.hint", icon: Clock },
  { id: "weather", title: "weather.title", hint: "settings.weather.hint", icon: CloudSun },
  { id: "sources", title: "common.inputs", hint: "settings.sources.hint", icon: Cable },
  // A product name needs no translation, so the title is the fixed name itself.
  { id: "bluetooth", name: FIXED_NAMES.bluetooth, hint: "settings.bluetooth.hint", icon: Bluetooth },
  { id: "language", title: "settings.language.title", hint: "settings.language.hint", icon: Languages },
  { id: "tv", title: "settings.tv.title", hint: "settings.tv.hint", icon: Tv },
  { id: "about", title: "settings.about.title", hint: "settings.about.hint", icon: Info },
] as const;
export type Category = (typeof categories)[number]["id"];
type CategoryEntry = (typeof categories)[number];

export const categoryTitle = (category: CategoryEntry, t: (key: MessageKey) => string) =>
  "name" in category ? category.name : t(category.title);
export interface SettingsDrawerState {
  category: Category;
  expanded: boolean;
}
