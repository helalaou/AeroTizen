import { act, fireEvent, screen } from "@testing-library/preact";
import { beforeEach, expect, test, vi } from "vitest";

import type { LauncherInstaller } from "../../../contracts/updates";
import { createLauncherUpdates } from "../../../services/createLauncherUpdates";
import { createNavigation } from "../../../shared/navigation/createNavigation";
import { createStore } from "../../../shared/state/createStore";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import type { SettingsDrawerState } from "../../layout/categories";

import { AboutSettings } from "./AboutSettings";

const COMMAND = "aerotizen update launcher";
const environment = vi.hoisted((): { current: unknown } => ({ current: {} }));
vi.mock("../../hooks/useSettingsEnvironment", () => ({ useSettingsEnvironment: () => environment.current }));

const setup = (installer: LauncherInstaller | null) => {
  environment.current = {
    drawer: createStore<SettingsDrawerState>({ category: "about", expanded: true }),
    navigation: createNavigation(() => undefined),
    updates: createLauncherUpdates("3.8.0", installer),
  };
  renderWithEnglish(<AboutSettings active />);
};
const createInstaller = (result: Promise<"needsComputer" | "restarting">, failedVersion: string | null = null) => ({
  failedVersion,
  install: vi.fn(() => result),
});
const updateButton = () => screen.queryByRole("button", { name: "Update now" });
const pressUpdate = () =>
  act(async () => {
    fireEvent.click(updateButton()!);
    await Promise.resolve();
  });

beforeEach(() => {
  localStorage.setItem(
    "aerotizen.launcherUpdate.check",
    JSON.stringify({ latest: "3.9.0", notes: [], attemptedAt: Date.now() }),
  );
});

test("a TV that can't install updates shows the computer command", () => {
  setup(null);
  expect(updateButton()).toBeNull();
  expect(screen.getByText(COMMAND)).toBeTruthy();
});

test("Update now installs the latest version once and stays busy until the launcher restarts", async () => {
  const installer = createInstaller(Promise.resolve("restarting"));
  setup(installer);
  expect(screen.queryByText(COMMAND)).toBeNull();
  await pressUpdate();
  await pressUpdate();
  expect(installer.install).toHaveBeenCalledExactlyOnceWith("3.9.0");
  expect(updateButton()!.getAttribute("aria-busy")).toBe("true");
});

test("an update that needs a computer turns the button off and shows the command", async () => {
  const installer = createInstaller(Promise.resolve("needsComputer"));
  setup(installer);
  await pressUpdate();
  await pressUpdate();
  expect(installer.install).toHaveBeenCalledTimes(1);
  expect(updateButton()!.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("This update can’t be installed from the TV.")).toBeTruthy();
  expect(screen.getByText(COMMAND)).toBeTruthy();
});

test("a failed update can be tried again", async () => {
  const installer = createInstaller(Promise.reject(new Error("offline")));
  setup(installer);
  await pressUpdate();
  expect(screen.getByText("Couldn’t install the update. Try again later.")).toBeTruthy();
  await pressUpdate();
  expect(installer.install).toHaveBeenCalledTimes(2);
});

test("About says when the available update didn't start on this TV", () => {
  setup(createInstaller(Promise.resolve("restarting"), "3.9.0"));
  expect(screen.getByText("The update didn’t start, so the installed version is back.")).toBeTruthy();
});
