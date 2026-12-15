import { act, fireEvent, screen } from "@testing-library/preact";
import { afterEach, expect, test, vi } from "vitest";

import { bindLauncherKeys } from "../../../app/bindLauncherKeys";
import type { BluetoothDevice, BluetoothSnapshot } from "../../../contracts/bluetooth";
import { launcherConfig } from "../../../launcherConfig";
import { InputScopeContext } from "../../../shared/input/context";
import { createInputScope } from "../../../shared/input/createInputScope";
import { createNavigation } from "../../../shared/navigation/createNavigation";
import { createStore } from "../../../shared/state/createStore";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import type { SettingsDrawerState } from "../../layout/categories";

import { BluetoothSettings } from "./BluetoothSettings";

const XBOX = "02:00:00:00:B7:01";
const DUALSENSE = "02:00:00:00:B7:02";
const GAMESIR = "02:00:00:00:B7:10";
const UNNAMED = "02:00:00:00:B7:21";

const device = (address: string, name: string, kind: BluetoothDevice["kind"], connected = false, paired = true) => ({
  address,
  name,
  kind,
  connected,
  paired,
});
const PAIRED: readonly BluetoothDevice[] = [
  device(XBOX, "Xbox Wireless Controller", "controller", true),
  device(DUALSENSE, "DualSense Wireless Controller", "controller"),
];
const ON: BluetoothSnapshot = {
  adapter: "on",
  found: [],
  paired: PAIRED,
  pairedLoaded: true,
  pairing: null,
  power: "idle",
  removing: null,
  scan: "idle",
};

const environment = vi.hoisted((): { current: unknown } => ({ current: {} }));
vi.mock("../../hooks/useSettingsEnvironment", () => ({ useSettingsEnvironment: () => environment.current }));

const disposers: (() => void)[] = [];
afterEach(() => disposers.splice(0).forEach((dispose) => dispose()));

const setup = (snapshot: Partial<BluetoothSnapshot> = {}, names: Record<string, string> = {}) => {
  const state = createStore<BluetoothSnapshot>({ ...ON, ...snapshot });
  const stopWatching = vi.fn();
  const bluetooth = {
    ...state,
    watch: vi.fn(() => stopWatching),
    turnOn: vi.fn(),
    scan: vi.fn(),
    pair: vi.fn(() => Promise.resolve(true)),
    unpair: vi.fn(() => Promise.resolve(true)),
    dispose: vi.fn(),
  };
  const settings = createStore({ bluetoothNames: names });
  const drawer = createStore<SettingsDrawerState>({ category: "bluetooth", expanded: true });
  const actions = {
    setBluetoothName: vi.fn((address: string, name: string) => {
      const { [address]: previous, ...others } = settings.getSnapshot().bluetoothNames;
      settings.set({ bluetoothNames: name ? { ...others, [address]: name } : others });
      return previous;
    }),
  };
  environment.current = {
    actions,
    drawer,
    navigation: createNavigation(() => undefined),
    services: { bluetooth, config: launcherConfig },
    settings,
  };
  const root = createInputScope({ modal: true });
  disposers.push(bindLauncherKeys(document, launcherConfig.KEY, [root]));
  const view = renderWithEnglish(
    <InputScopeContext.Provider value={root}>
      <BluetoothSettings active />
    </InputScopeContext.Provider>,
  );
  const update = (patch: Partial<BluetoothSnapshot>) => act(() => state.set({ ...state.getSnapshot(), ...patch }));
  const back = () =>
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: launcherConfig.KEY.BACK, bubbles: true }));
      document.dispatchEvent(new KeyboardEvent("keyup", { keyCode: launcherConfig.KEY.BACK, bubbles: true }));
    });
  return { bluetooth, stopWatching, actions, drawer, view, update, back };
};

const row = (address: string) => document.querySelector(`[data-bluetooth-device="${address}"]`) as HTMLElement;
const button = (name: string) => screen.getByRole("button", { name });
// Lets the awaited service command resolve before the next assertion.
const clickAndSettle = (node: HTMLElement) =>
  act(() => {
    fireEvent.click(node);
    return Promise.resolve();
  });
const type = (field: HTMLInputElement, value: string) =>
  act(() => {
    field.focus();
    fireEvent.input(field, { target: { value } });
    field.blur();
  });

test("missing Bluetooth and a switched-off adapter show their own messages", async () => {
  const { bluetooth, update } = setup({ adapter: "unavailable" });
  expect(screen.getByRole("status").textContent).toBe("Bluetooth isn’t available on this TV.");
  await update({ adapter: "off" });
  fireEvent.click(button("Turn on Bluetooth"));
  expect(bluetooth.turnOn).toHaveBeenCalledOnce();
  await update({ power: "busy" });
  expect(button("Turning on…").getAttribute("aria-busy")).toBe("true");
  await update({ power: "failed" });
  expect(screen.getByRole("status").textContent).toContain("Couldn’t turn on Bluetooth.");
});

test("the paired list is watched only while its pane is current and Settings is open", async () => {
  const { bluetooth, stopWatching, drawer, view } = setup();
  expect(bluetooth.watch).toHaveBeenCalledOnce();
  await act(() => drawer.set({ category: "about", expanded: false }));
  expect(stopWatching).toHaveBeenCalledOnce();
  await act(() => drawer.set({ category: "bluetooth", expanded: false }));
  expect(bluetooth.watch).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(stopWatching).toHaveBeenCalledTimes(2);
});

test("paired rows show kind, local name, original name and connection state", () => {
  setup({}, { [XBOX]: "GameSir" });
  const xbox = row(XBOX);
  expect(xbox.dataset.bluetoothKind).toBe("controller");
  expect(xbox.textContent).toBe("GameSirXbox Wireless ControllerConnected");
  expect(xbox.getAttribute("aria-label")).toBe("GameSir, Controller, Connected");
  expect(row(DUALSENSE).textContent).toBe("DualSense Wireless ControllerPaired");
  const order = [...document.querySelectorAll("[data-bluetooth-paired] [data-bluetooth-device]")];
  expect(order.map((node) => (node as HTMLElement).dataset.bluetoothDevice)).toEqual([XBOX, DUALSENSE]);
});

test("an empty or loading list explains itself", async () => {
  const { update } = setup({ paired: [], pairedLoaded: false });
  expect(screen.getByText("Checking paired devices…")).toBeTruthy();
  await update({ pairedLoaded: true });
  expect(screen.getByText("No paired devices yet.")).toBeTruthy();
});

test("selecting a device opens rename, reset and remove; Back closes them", async () => {
  const { actions, back } = setup({}, { [XBOX]: "GameSir" });
  fireEvent.click(row(DUALSENSE));
  expect(row(DUALSENSE).getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Press a button on the controller to connect it.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reset name" })).toBeNull();
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Name for DualSense Wireless Controller" });
  expect(field.value).toBe("DualSense Wireless Controller");
  await type(field, "  Couch pad  ");
  expect(actions.setBluetoothName).toHaveBeenLastCalledWith(DUALSENSE, "Couch pad");
  expect(row(DUALSENSE).textContent).toContain("Couch pad");

  // Typing the original name back clears the local name.
  await type(field, "DualSense Wireless Controller");
  expect(actions.setBluetoothName).toHaveBeenLastCalledWith(DUALSENSE, "");

  fireEvent.click(row(XBOX));
  expect(row(DUALSENSE).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Press a button on the controller to connect it.")).toBeNull();
  fireEvent.click(button("Reset name"));
  expect(actions.setBluetoothName).toHaveBeenLastCalledWith(XBOX, "");
  expect(row(XBOX).textContent).toBe("Xbox Wireless ControllerConnected");

  await back();
  expect(row(XBOX).getAttribute("aria-expanded")).toBe("false");
  expect(document.querySelector("[data-bluetooth-actions]")).toBeNull();
});

test("removing asks first, unpairs and forgets the local name", async () => {
  const { bluetooth, actions, back, update } = setup({}, { [XBOX]: "GameSir" });
  fireEvent.click(row(XBOX));
  fireEvent.click(button("Remove"));
  expect(screen.getByRole("alert").textContent).toBe("Remove GameSir? You’ll need to pair it again to use it.");
  await back();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(document.querySelector("[data-bluetooth-actions]")).not.toBeNull();
  fireEvent.click(button("Remove"));
  fireEvent.click(button("Cancel"));
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(button("Remove"));
  bluetooth.unpair.mockResolvedValueOnce(false);
  await clickAndSettle(button("Remove"));
  expect(actions.setBluetoothName).not.toHaveBeenCalled();
  await update({ removing: { address: XBOX, status: "failed", failure: "failed" } });
  expect(screen.getByText("Couldn’t remove GameSir. Try again.")).toBeTruthy();
  await clickAndSettle(button("Remove"));
  expect(bluetooth.unpair).toHaveBeenLastCalledWith(XBOX);
  expect(actions.setBluetoothName).toHaveBeenCalledExactlyOnceWith(XBOX, "");
  expect(document.querySelector("[data-bluetooth-actions]")).toBeNull();
});

test("searching lists named devices first, hides unnamed ones until asked and pairs a selection", async () => {
  const { bluetooth, update } = setup();
  expect(screen.getByText("Put your controller in pairing mode first.")).toBeTruthy();
  fireEvent.click(button("Add a device"));
  expect(bluetooth.scan).toHaveBeenCalledOnce();
  await update({
    scan: "scanning",
    found: [
      device(GAMESIR, "GameSir-G7 Pro 8K", "controller", false, false),
      device(UNNAMED, UNNAMED, "other", false, false),
    ],
  });
  expect(button("Searching…").getAttribute("aria-disabled")).toBe("true");
  expect(row(GAMESIR)).toBeTruthy();
  expect(row(UNNAMED)).toBeNull();
  fireEvent.click(screen.getByRole("switch", { name: "Show unnamed devices" }));
  expect(row(UNNAMED)).toBeTruthy();

  await clickAndSettle(row(GAMESIR));
  expect(bluetooth.pair).toHaveBeenCalledExactlyOnceWith(GAMESIR);
  await update({ scan: "done", pairing: { address: GAMESIR, status: "busy" } });
  expect(row(GAMESIR).textContent).toContain("Pairing…");
  expect(row(GAMESIR).getAttribute("aria-busy")).toBe("true");
  fireEvent.click(row(UNNAMED));
  expect(bluetooth.pair).toHaveBeenCalledOnce();

  await update({ pairing: { address: GAMESIR, status: "failed", failure: "timeout" } });
  expect(screen.getByText("Couldn’t pair GameSir-G7 Pro 8K")).toBeTruthy();
  await clickAndSettle(button("Try again"));
  expect(bluetooth.pair).toHaveBeenCalledTimes(2);
  expect(button("Search again")).toBeTruthy();
});

test("a finished search without results says so", async () => {
  const { update } = setup();
  await update({ scan: "done" });
  expect(screen.getByRole("status").textContent).toBe("No new devices found.");
  await update({ scan: "failed" });
  expect(screen.getByRole("status").textContent).toBe("Couldn’t search for devices. Try again.");
});
