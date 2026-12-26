import { createRef, render } from "preact";
import { flushSync } from "preact/compat";

import type { SettingsStore } from "../contracts/preferences";
import type { StatusStores } from "../contracts/status";
import type { LauncherUpdateNotice } from "../contracts/updates";
import type { LauncherRuntime } from "../platform/tizen/launcherRuntime";
import { describeApp } from "../shared/apps/appPresentation";
import type { Translations } from "../shared/i18n/createTranslations";
import { TranslationContext } from "../shared/i18n/useTranslation";
import { InputScopeContext } from "../shared/input/context";

import { Home } from "./components/Home/Home";
import { createHomeController } from "./state/createHomeController";
import { createHomeInventory } from "./state/createHomeInventory";

export const mountHome = (
  runtime: LauncherRuntime,
  settings: SettingsStore,
  mount: HTMLElement,
  status: StatusStores,
  translations: Translations,
  updates: LauncherUpdateNotice,
  onBackdropVisibilityChange: (visible: boolean) => void,
) => {
  const document = mount.ownerDocument;
  const artworkEnvironment = { tv: !!runtime.tizen };
  const initialTheme = document.body.getAttribute("data-theme") || "";
  // Apply the shell appearance before any Home focus geometry is measured.
  const syncShell = () => {
    const values = settings.getSnapshot();
    document.body.setAttribute("data-theme", values.theme);
    document.documentElement.setAttribute("data-performance-mode", String(values.performanceMode));
    document.documentElement.setAttribute("data-text-size", values.textSize);
  };
  syncShell();
  const unsubscribeShell = settings.subscribe(syncShell);
  const inventory = createHomeInventory(runtime, settings, flushSync);
  const rows = createRef<HTMLElement>();
  const environment = createHomeController(
    {
      runtime,
      settings,
      inventory,
      status,
      updates,
      rows,
      appItems: createRef<HTMLDivElement>(),
      appViewport: createRef<HTMLDivElement>(),
      continueItems: createRef<HTMLDivElement>(),
      continueViewport: createRef<HTMLDivElement>(),
      viewport: createRef<HTMLDivElement>(),
      nodes: new Map(),
      showMoveInstructions: () => runtime.toast(translations.getSnapshot().t("home.moveInstructions")),
      describe: (app) => describeApp(app, artworkEnvironment),
    },
    flushSync,
  );
  const refresh = () => {
    inventory.refresh();
    environment.bridge.focus();
  };
  const bridge = { ...environment.bridge, render: refresh, buildRows: refresh, refreshApps: refresh };
  const dispose = () => {
    environment.bridge.blur();
    render(null, mount);
    inventory.dispose();
    unsubscribeShell();
    document.body.setAttribute("data-theme", initialTheme);
    document.documentElement.removeAttribute("data-performance-mode");
    document.documentElement.removeAttribute("data-text-size");
  };
  try {
    render(
      <TranslationContext.Provider value={translations}>
        <InputScopeContext.Provider value={environment.bridge.inputScope}>
          <Home env={environment} onBackdropVisibilityChange={onBackdropVisibilityChange} />
        </InputScopeContext.Provider>
      </TranslationContext.Provider>,
      mount,
    );
    return { bridge, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
};
