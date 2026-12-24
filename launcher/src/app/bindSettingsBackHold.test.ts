import type { TestContext } from "vitest";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { launcherConfig } from "../launcherConfig";
import { createInputScope } from "../shared/input/createInputScope";
import { createStore } from "../shared/state/createStore";

import { bindLauncherKeys } from "./bindLauncherKeys";
import { bindSettingsBackHold } from "./bindSettingsBackHold";

const { KEY, LONG_PRESS_MS } = launcherConfig;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

type Harness = ReturnType<typeof createHarness>;

const createHarness = (onTestFinished: TestContext["onTestFinished"]) => {
  const open = createStore(true);
  const notice = createStore(false);
  const step = vi.fn();
  const home = vi.fn();
  const close = vi.fn(() => open.set(false));
  const settings = {
    close,
    inputScope: createInputScope({
      modal: true,
      isActive: open.getSnapshot,
      subscribe: open.subscribe,
      handle({ phase }) {
        if (phase === "down") {
          step();
        }
        return "native";
      },
    }),
  };
  const scopes = [
    createInputScope({
      isActive: notice.getSnapshot,
      subscribe: notice.subscribe,
      handle() {
        notice.set(false);
        return "handled";
      },
    }),
    settings.inputScope,
    createInputScope({
      handle() {
        home();
        return "native";
      },
    }),
  ];
  const unbindHold = bindSettingsBackHold({ document, holdMs: LONG_PRESS_MS, keys: KEY, scopes, settings });
  const unbindKeys = bindLauncherKeys(document, KEY, scopes);
  onTestFinished(() => {
    unbindHold();
    unbindKeys();
  });
  const dispatch = (type: "keydown" | "keyup", keyCode: number) =>
    document.dispatchEvent(new KeyboardEvent(type, { keyCode, cancelable: true }));
  return { close, dispatch, home, notice, settings, step, unbindHold };
};

test.for([
  { name: "Back", code: KEY.BACK },
  { name: "Escape", code: KEY.ESC },
])("holding $name steps back once, then closes Settings without reaching Home", ({ code }, { onTestFinished }) => {
  const h = createHarness(onTestFinished);
  // Leaving a pane or a text field replaces the scope that received the press.
  h.step.mockImplementation(() => h.settings.inputScope.registerChild(createInputScope()));
  h.dispatch("keydown", code);
  vi.advanceTimersByTime(LONG_PRESS_MS - 1);
  h.dispatch("keydown", code);
  expect(h.close).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(h.close).toHaveBeenCalledOnce();
  h.dispatch("keydown", code);
  h.dispatch("keyup", code);
  expect(h.step).toHaveBeenCalledOnce();
  expect(h.home).not.toHaveBeenCalled();
});

test("short presses only step back and never add up to a hold", ({ onTestFinished }) => {
  const h = createHarness(onTestFinished);
  for (let press = 1; press <= 3; press++) {
    h.dispatch("keydown", KEY.BACK);
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    h.dispatch("keyup", KEY.BACK);
    expect(h.step).toHaveBeenCalledTimes(press);
  }
  vi.advanceTimersByTime(LONG_PRESS_MS);
  expect(h.close).not.toHaveBeenCalled();
});

test.for([
  { name: "another key", interrupt: (h: Harness) => h.dispatch("keydown", KEY.DOWN) },
  { name: "window blur", interrupt: () => window.dispatchEvent(new Event("blur")) },
  { name: "disposal", interrupt: (h: Harness) => h.unbindHold() },
])("$name cancels a hold", ({ interrupt }, { onTestFinished }) => {
  const h = createHarness(onTestFinished);
  h.dispatch("keydown", KEY.BACK);
  interrupt(h);
  vi.advanceTimersByTime(LONG_PRESS_MS);
  expect(h.close).not.toHaveBeenCalled();
});

test("hiding the launcher cancels a hold", ({ onTestFinished }) => {
  const h = createHarness(onTestFinished);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  onTestFinished(() => hidden.mockRestore());
  h.dispatch("keydown", KEY.BACK);
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(LONG_PRESS_MS);
  expect(h.close).not.toHaveBeenCalled();
});

test("holding Back on a notice above Settings leaves Settings open", ({ onTestFinished }) => {
  const h = createHarness(onTestFinished);
  h.notice.set(true);
  h.dispatch("keydown", KEY.BACK);
  vi.advanceTimersByTime(LONG_PRESS_MS);
  expect(h.notice.getSnapshot()).toBe(false);
  expect(h.close).not.toHaveBeenCalled();
});
