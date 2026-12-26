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
import { BLUETOOTH_FOCUS } from "./useBluetoothSettings";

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
  const navigation = createNavigation(() => undefined);
  // The test DOM has no layout, so focus is read from the last key the pane selected.
  const select = vi.spyOn(navigation, "select");
  const focused = () => select.mock.lastCall?.[0];
  environment.current = {
    actions,
    drawer,
    navigation,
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
  return { bluetooth, stopWatching, actions, drawer, navigation, focused, view, update, back };
};

const row = (address: string) => document.querySelector(`[data-bluetooth-device="${address}"]`) as HTMLElement;
const title = (address: string) => row(address).querySelector("[data-settings-heading-title]")?.textContent;
const summary = (address: string) => row(address).querySelector("[data-settings-heading-description]")?.textContent;
const order = (list: string) =>
  [...document.querySelectorAll(`[${list}] [data-bluetooth-device]`)].map(
    (node) => (node as HTMLElement).dataset.bluetoothDevice,
  );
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

test("adding a device comes first, with its label on the left and the button on the right", () => {
  setup();
  const fields = document.querySelectorAll("[data-bluetooth-state='on'] [data-settings-field]");
  const add = fields[0];
  expect(add.querySelector("[data-settings-heading-title]")?.textContent).toBe("Add a device");
  expect(add.querySelector("[data-settings-heading-description]")?.textContent).toBe(
    "Put the device in pairing mode first.",
  );
  expect(add.querySelector("[data-settings-field-controls]")?.textContent).toBe("Search");
});

test("paired devices are rows with name, kind and state, and a Manage button on the right", () => {
  setup({}, { [XBOX]: "GameSir" });
  const xbox = row(XBOX);
  expect(xbox.dataset.bluetoothKind).toBe("controller");
  expect(title(XBOX)).toBe("GameSir");
  expect(summary(XBOX)).toBe("ControllerConnectedXbox Wireless Controller");
  expect(title(DUALSENSE)).toBe("DualSense Wireless Controller");
  expect(summary(DUALSENSE)).toBe("ControllerPaired");
  expect(button("Manage GameSir").textContent).toBe("Manage");
  expect(button("Manage GameSir").getAttribute("aria-expanded")).toBe("false");
  expect(order("data-bluetooth-paired")).toEqual([XBOX, DUALSENSE]);
});

test("two paired entries with the same name show their addresses", () => {
  const OLD = "02:00:00:00:B7:09";
  setup({ paired: [...PAIRED, device(OLD, "Xbox Wireless Controller", "controller")] });
  expect(summary(XBOX)).toBe("ControllerConnected" + XBOX);
  expect(summary(OLD)).toBe("ControllerPaired" + OLD);
  expect(summary(DUALSENSE)).toBe("ControllerPaired");
});

test("an empty or loading list explains itself", async () => {
  const { update } = setup({ paired: [], pairedLoaded: false });
  expect(screen.getByText("Checking paired devices…")).toBeTruthy();
  await update({ pairedLoaded: true });
  expect(screen.getByText("No paired devices yet.")).toBeTruthy();
});

test("Manage opens rename, reset and remove; Back closes them and returns to the button", async () => {
  const { actions, back, focused } = setup({}, { [XBOX]: "GameSir" });
  fireEvent.click(button("Manage DualSense Wireless Controller"));
  expect(button("Manage DualSense Wireless Controller").getAttribute("aria-expanded")).toBe("true");
  expect(button("Manage DualSense Wireless Controller").textContent).toBe("Done");
  expect(row(DUALSENSE).querySelector("[data-bluetooth-actions]")).not.toBeNull();
  expect(screen.getByText("Press a button on the device to connect it.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reset name" })).toBeNull();
  const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Name for DualSense Wireless Controller" });
  expect(field.value).toBe("DualSense Wireless Controller");
  await type(field, "  Couch pad  ");
  expect(actions.setBluetoothName).toHaveBeenLastCalledWith(DUALSENSE, "Couch pad");
  expect(title(DUALSENSE)).toBe("Couch pad");

  // Typing the original name back clears the local name.
  await type(field, "DualSense Wireless Controller");
  expect(actions.setBluetoothName).toHaveBeenLastCalledWith(DUALSENSE, "");

  fireEvent.click(button("Manage GameSir"));
  expect(button("Manage DualSense Wireless Controller").getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Press a button on the device to connect it.")).toBeNull();
  fireEvent.click(button("Reset name"));
  expect(actions.setBluetoothName).toHaveBeenLastCalledWith(XBOX, "");
  expect(title(XBOX)).toBe("Xbox Wireless Controller");

  await back();
  expect(button("Manage Xbox Wireless Controller").getAttribute("aria-expanded")).toBe("false");
  expect(document.querySelector("[data-bluetooth-actions]")).toBeNull();
  expect(focused()).toBe(BLUETOOTH_FOCUS.device(XBOX));
});

test("removing asks first, unpairs, forgets the local name and moves focus to the next device", async () => {
  const { bluetooth, actions, back, update, focused } = setup({}, { [XBOX]: "GameSir" });
  fireEvent.click(button("Manage GameSir"));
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
  bluetooth.unpair.mockImplementationOnce(() => {
    void act(() => bluetooth.set({ ...bluetooth.getSnapshot(), removing: null, paired: [PAIRED[1]] }));
    return Promise.resolve(true);
  });
  await clickAndSettle(button("Remove"));
  expect(bluetooth.unpair).toHaveBeenLastCalledWith(XBOX);
  expect(actions.setBluetoothName).toHaveBeenCalledExactlyOnceWith(XBOX, "");
  expect(document.querySelector("[data-bluetooth-actions]")).toBeNull();
  expect(focused()).toBe(BLUETOOTH_FOCUS.device(DUALSENSE));
});

test("removing the last device moves focus to Add a device", async () => {
  const { bluetooth, focused } = setup({ paired: [PAIRED[0]] });
  fireEvent.click(button("Manage Xbox Wireless Controller"));
  fireEvent.click(button("Remove"));
  bluetooth.unpair.mockImplementationOnce(() => {
    void act(() => bluetooth.set({ ...bluetooth.getSnapshot(), paired: [] }));
    return Promise.resolve(true);
  });
  await clickAndSettle(button("Remove"));
  expect(focused()).toBe(BLUETOOTH_FOCUS.add);
});

test("a device removed elsewhere while open closes its actions and keeps focus in the pane", async () => {
  const { update, focused } = setup();
  fireEvent.click(button("Manage Xbox Wireless Controller"));
  expect(focused()).toBe(BLUETOOTH_FOCUS.rename);
  await update({ paired: [PAIRED[1]] });
  expect(document.querySelector("[data-bluetooth-actions]")).toBeNull();
  expect(focused()).toBe(BLUETOOTH_FOCUS.add);
});

test("searching lists named devices first and unnamed ones by address, and pairs a selection", async () => {
  const { bluetooth, update } = setup();
  fireEvent.click(button("Search"));
  expect(bluetooth.scan).toHaveBeenCalledOnce();
  await update({
    scan: "scanning",
    found: [
      device(GAMESIR, "GameSir-G7 Pro 8K", "controller", false, false),
      device(UNNAMED, UNNAMED, "other", false, false),
    ],
  });
  expect(button("Searching…").getAttribute("aria-disabled")).toBe("true");
  expect(order("data-bluetooth-found")).toEqual([GAMESIR, UNNAMED]);
  expect(title(UNNAMED)).toBe(UNNAMED);
  expect(summary(UNNAMED)).toBe("Device");
  expect(screen.queryByRole("switch")).toBeNull();

  fireEvent.click(button("Pair GameSir-G7 Pro 8K"));
  expect(bluetooth.pair).toHaveBeenCalledExactlyOnceWith(GAMESIR);
  await update({ scan: "done", pairing: { address: GAMESIR, status: "busy" } });
  expect(button("Pair GameSir-G7 Pro 8K").textContent).toBe("Pairing…");
  expect(button("Pair GameSir-G7 Pro 8K").getAttribute("aria-busy")).toBe("true");
  fireEvent.click(button("Pair GameSir-G7 Pro 8K"));
  fireEvent.click(button("Pair " + UNNAMED));
  expect(bluetooth.pair).toHaveBeenCalledOnce();
  expect(button("Search again").getAttribute("aria-disabled")).toBe("true");

  await update({ pairing: { address: GAMESIR, status: "failed", failure: "timeout" } });
  expect(summary(GAMESIR)).toBe("ControllerCouldn’t pair. Make sure it’s in pairing mode, then try again.");
  expect(button("Pair GameSir-G7 Pro 8K").textContent).toBe("Try again");
  fireEvent.click(button("Pair GameSir-G7 Pro 8K"));
  expect(bluetooth.pair).toHaveBeenCalledTimes(2);
  expect(button("Search again").getAttribute("aria-disabled")).toBe("false");
});

test("focus on a nearby device follows it into the paired list once it pairs", async () => {
  const gamesir = device(GAMESIR, "GameSir-G7 Pro 8K", "controller", false, false);
  const { update, navigation, focused } = setup({ scan: "done", found: [gamesir] });
  navigation.select(BLUETOOTH_FOCUS.found(GAMESIR));
  await update({ found: [], paired: [...PAIRED, { ...gamesir, paired: true }] });
  expect(focused()).toBe(BLUETOOTH_FOCUS.device(GAMESIR));
});

test("a finished search without results says so", async () => {
  const { update } = setup();
  await update({ scan: "done" });
  expect(screen.getByRole("status").textContent).toBe("No new devices found.");
  await update({ scan: "failed" });
  expect(screen.getByRole("status").textContent).toBe("Couldn’t search for devices. Try again.");
});
