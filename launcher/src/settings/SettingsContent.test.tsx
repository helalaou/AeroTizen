import { act } from "@testing-library/preact";
import { afterEach, expect, test, vi } from "vitest";

import { bindLauncherKeys } from "../app/bindLauncherKeys";
import type { LauncherUpdateNotice } from "../contracts/updates";
import { launcherConfig } from "../launcherConfig";
import type { LauncherPlatform, LauncherRuntime } from "../platform/tizen/launcherRuntime";
import { createClockService } from "../services/createClockService";
import { createSettingsService } from "../services/createSettingsService";
import { createTranslations } from "../shared/i18n/createTranslations";
import { createStore } from "../shared/state/createStore";
import { createTestStatus } from "../test/createTestStatus";

import { mountSettings } from "./index";

const { KEY } = launcherConfig;
const CONTROL_SIZE = 100;

const disposers: (() => void)[] = [];
afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  vi.restoreAllMocks();
});

// The test DOM has no layout: give each section and each settings field its own row of controls.
const layOutFields = () => {
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockImplementation(function (this: HTMLElement) {
    return this.closest("[hidden]") ? null : document.body;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(CONTROL_SIZE);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const field = this.closest("[data-settings-field]");
    const row = field
      ? [...document.querySelectorAll("[data-settings-field]")].indexOf(field) + 1
      : Math.max([...document.querySelectorAll("[data-key^='section:']")].indexOf(this), 0);
    const column = field ? [...field.querySelectorAll("[data-key]")].indexOf(this) : 0;
    return new DOMRect(column * CONTROL_SIZE, row * CONTROL_SIZE, CONTROL_SIZE, CONTROL_SIZE);
  });
};

const click = (key: string) => act(() => document.querySelector<HTMLElement>(`[data-key="${key}"]`)?.click());
const openCategory = (category: string) => click("section:" + category);
const focusedKey = () => document.querySelector<HTMLElement>("[data-focused]")?.dataset.key;

const openSettings = () => {
  layOutFields();
  const settings = createSettingsService({
    locale: { timeFormat: () => "24", tempUnit: () => "C" },
    speedRange: launcherConfig.SPEED,
    storage: { getItem: () => null, setItem: () => undefined },
    storageKey: launcherConfig.STORAGE_KEY,
  });
  const clock = createClockService({
    now: Date.now,
    platform: {
      dateTimeFormat: (locales, options) => new Intl.DateTimeFormat(locales, options),
      getDatePattern: () => "dd/mm/yyyy",
      getLocales: () => ["en"],
      getTimePattern: () => "HH:mm",
    },
    timers: window,
  });
  const unwatchBluetooth = vi.fn();
  const headphones = { address: "02:00:00:00:00:01", connected: true, kind: "audio", name: "Headphones", paired: true };
  const inputs = createStore<{ sources: { editName: string; port: string; type: string }[] }>({ sources: [] });
  const runtime = {
    apps: createStore({ all: [] }),
    bluetooth: {
      ...createStore({ adapter: "on", found: [], paired: [headphones], pairedLoaded: true }),
      watch: () => unwatchBluetooth,
    },
    clock,
    config: launcherConfig,
    inputs: {
      ...inputs,
      canLearnIpControlInput: () => false,
      portName: ({ port }: { port: string }) => port,
    },
    weather: createTestStatus().weather,
  } as unknown as LauncherRuntime;
  const platform = {
    backgrounds: { list: [], webGL: createStore(undefined) },
  } as unknown as LauncherPlatform;
  const updates: LauncherUpdateNotice = {
    ...createStore({
      check: "idle",
      install: "unsupported",
      installedVersion: "1.0.0",
      latestVersion: null,
      releaseNotes: [],
      unread: false,
    } as const),
    acknowledge: () => undefined,
    checkNow: () => undefined,
    install: () => undefined,
    tizenVersion: null,
  };
  const host = document.body.appendChild(document.createElement("div"));
  let open!: () => void;
  void act(() => {
    const { bridge, dispose } = mountSettings(runtime, platform, settings, host, createTranslations("en"), updates);
    open = () => void act(() => bridge.open());
    bridge.open();
    disposers.push(bindLauncherKeys(document, KEY, [bridge.inputScope]), dispose, () => host.remove());
  });
  const press = (keyCode: number) => {
    void act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { keyCode, bubbles: true }));
      document.dispatchEvent(new KeyboardEvent("keyup", { keyCode, bubbles: true }));
    });
  };
  // Names the settings that Down passes on its way to the last one.
  const walkDown = () => {
    const passed: (string | undefined)[] = [];
    for (;;) {
      press(KEY.DOWN);
      const setting = focusedKey()?.split(":")[0];
      if (setting === passed[passed.length - 1]) {
        return passed;
      }
      passed.push(setting);
    }
  };
  return { clock, inputs, open, press, settings, unwatchBluetooth, walkDown };
};

test("moving through the sections draws no page again", () => {
  const { clock, press } = openSettings();
  // The clock page asks for its examples each time it is drawn.
  const drawClockPage = vi.spyOn(clock, "formatTime");
  const sections = ["section:apps", "section:wallpaper", "section:status", "section:weather"];
  const passed = sections.map(() => {
    press(KEY.DOWN);
    return focusedKey();
  });
  expect(passed).toEqual(sections);
  expect(drawClockPage).not.toHaveBeenCalled();
});

test("a change draws only the page on the screen, and the others show it when they are opened", async () => {
  const { clock, open, press, settings } = openSettings();
  const drawClockPage = vi.spyOn(clock, "formatTime");
  const networkShown = () => document.querySelector("[data-key=network-visibility]")?.getAttribute("aria-checked");
  await act(() => settings.update({ showNetwork: false }));
  expect(drawClockPage).not.toHaveBeenCalled();
  await openCategory("status");
  expect(networkShown()).toBe("false");

  press(KEY.BACK);
  press(KEY.BACK);
  drawClockPage.mockClear();
  await act(() => settings.update({ showNetwork: true }));
  expect(drawClockPage).not.toHaveBeenCalled();
  open();
  expect(networkShown()).toBe("true");
});

test("Down follows the rows that the chosen launcher layout shows", () => {
  const { press, settings, walkDown } = openSettings();
  press(KEY.RIGHT);
  press(KEY.RIGHT);
  press(KEY.ENTER);
  expect(settings.getSnapshot().homeLayout).toBe("cinema");
  const cinemaRows = walkDown();
  expect(cinemaRows).toContain("home-card-columns");
  expect(cinemaRows).not.toContain("home-app-layout");

  cinemaRows.forEach(() => press(KEY.UP));
  press(KEY.ENTER);
  expect(settings.getSnapshot().homeLayout).toBe("standard");
  expect(walkDown()).toContain("home-app-layout");
});

test.each([
  ["weather", ["weather:change"]],
  ["bluetooth", ["bluetooth:device:02:00:00:00:00:01", "bluetooth:remove"]],
])("leaving %s with something open moves the focus back to the section list", async (category, controls) => {
  const { press } = openSettings();
  await openCategory(category);
  for (const control of controls) {
    await click(control);
  }
  press(KEY.IME_CANCEL);
  for (let presses = 0; presses < 5 && !focusedKey()?.startsWith("section:"); presses++) {
    press(KEY.LEFT);
  }
  expect(focusedKey()).toBe("section:" + category);
});

test("closing Settings stops the page that was open", async () => {
  const { press, unwatchBluetooth } = openSettings();
  await openCategory("bluetooth");
  press(KEY.BACK);
  expect(unwatchBluetooth).not.toHaveBeenCalled();
  press(KEY.BACK);
  expect(unwatchBluetooth).toHaveBeenCalledTimes(1);
});

test("holding Down passes the Inputs section after the list of inputs changed on another page", async () => {
  const { inputs, press } = openSettings();
  const hold = () =>
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: KEY.DOWN, bubbles: true }));
    });
  while (focusedKey() !== "section:weather") {
    press(KEY.DOWN);
  }
  await act(() => inputs.set({ sources: [{ editName: "", port: "HDMI 1", type: "HDMI" }] }));
  await hold();
  expect(focusedKey()).toBe("section:sources");
  await hold();
  expect(focusedKey()).toBe("section:bluetooth");
});
