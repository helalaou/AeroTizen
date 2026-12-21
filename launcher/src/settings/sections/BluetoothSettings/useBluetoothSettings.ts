import { flushSync } from "preact/compat";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";

import type { BluetoothDevice } from "../../../contracts/bluetooth";
import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { useInputScope } from "../../../shared/input/useInputScope";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";

const FOUND_PREFIX = "bluetooth:found:";
export const BLUETOOTH_ACTIONS_ID = "bluetooth-device-actions";

export const BLUETOOTH_FOCUS = {
  add: "bluetooth:add",
  cancelRemove: "bluetooth:cancel-remove",
  confirmRemove: "bluetooth:confirm-remove",
  device: (address: string) => "bluetooth:device:" + address,
  found: (address: string) => FOUND_PREFIX + address,
  remove: "bluetooth:remove",
  rename: "bluetooth:rename",
  resetName: "bluetooth:reset-name",
  turnOn: "bluetooth:turn-on",
} as const;

// View state for the Bluetooth pane. The service owns adapter state and native calls.
export const useBluetoothSettings = (active: boolean) => {
  const { services, drawer, navigation, actions, settings } = useSettingsEnvironment();
  const { bluetooth } = services;
  const state = useStore(bluetooth);
  const names = useStoreSelector(settings, (snapshot) => snapshot.bluetoothNames);
  const current = useStoreSelector(drawer, (drawerState) => drawerState.category === "bluetooth");
  const expanded = useStoreSelector(drawer, (drawerState) => drawerState.expanded);
  const watching = active && current;
  const open = watching && expanded;
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const selectedDevice = state.paired.find((device) => device.address === selected);

  useEffect(() => (watching ? bluetooth.watch() : undefined), [watching, bluetooth]);
  useLayoutEffect(() => {
    // Leaving the pane, or a device disappearing, closes its actions.
    if (!open || (selected && state.pairedLoaded && !selectedDevice)) {
      if (open && selected) {
        // The device went away elsewhere; keep focus on a control that stays put.
        navigation.select(BLUETOOTH_FOCUS.add);
      }
      setSelected(null);
      setConfirming(false);
    }
  }, [open, selected, selectedDevice, state.pairedLoaded, navigation]);
  useLayoutEffect(() => {
    navigation.invalidate();
    // A nearby device in focus that is now paired takes the focus with it to the paired list.
    const focused = navigation.getSnapshot();
    const address = focused?.startsWith(FOUND_PREFIX) ? focused.slice(FOUND_PREFIX.length) : undefined;
    if (
      address &&
      !state.found.some((device) => device.address === address) &&
      state.paired.some((device) => device.address === address)
    ) {
      navigation.select(BLUETOOTH_FOCUS.device(address));
    }
    // Do not move focus away from a name being typed.
    if (open && !(document.activeElement instanceof HTMLInputElement)) {
      navigation.focus();
    }
  }, [state, selected, confirming, names, open, navigation]);

  const closeActions = () => {
    const address = selected;
    flushSync(() => {
      setSelected(null);
      setConfirming(false);
      if (address) {
        navigation.select(BLUETOOTH_FOCUS.device(address));
      }
    });
  };
  const inputScope = useInputScope({
    isActive: () => open && selected !== null,
    handle({ action, phase }) {
      if (phase !== "down" || action !== "back") {
        return "unhandled";
      }
      if (confirming) {
        flushSync(() => {
          setConfirming(false);
          navigation.select(BLUETOOTH_FOCUS.remove);
        });
      } else {
        closeActions();
      }
      navigation.focus();
      return "handled";
    },
  });

  return {
    ...state,
    confirming,
    inputScope,
    names,
    selected: selectedDevice ?? null,
    displayName: (device: BluetoothDevice) => names[device.address] || device.name,
    toggleDevice(device: BluetoothDevice) {
      if (selected === device.address) {
        closeActions();
        return;
      }
      flushSync(() => {
        setSelected(device.address);
        setConfirming(false);
        navigation.select(BLUETOOTH_FOCUS.rename);
      });
    },
    rename(device: BluetoothDevice, name: string) {
      // Clearing the field or typing the original name removes the local name.
      actions.setBluetoothName(device.address, name === device.name ? "" : name);
    },
    resetName(device: BluetoothDevice) {
      actions.setBluetoothName(device.address, "");
      navigation.select(BLUETOOTH_FOCUS.rename);
    },
    askRemove() {
      flushSync(() => {
        setConfirming(true);
        navigation.select(BLUETOOTH_FOCUS.cancelRemove);
      });
    },
    cancelRemove() {
      flushSync(() => {
        setConfirming(false);
        navigation.select(BLUETOOTH_FOCUS.remove);
      });
    },
    async remove(device: BluetoothDevice) {
      // Read the neighbors first: the list no longer holds the device once unpairing succeeds.
      const index = bluetooth.getSnapshot().paired.findIndex((item) => item.address === device.address);
      const others = bluetooth.getSnapshot().paired.filter((item) => item.address !== device.address);
      const neighbor = others[Math.min(Math.max(index, 0), others.length - 1)];
      if (await bluetooth.unpair(device.address)) {
        actions.setBluetoothName(device.address, "");
        flushSync(() => {
          setSelected(null);
          setConfirming(false);
          navigation.select(neighbor ? BLUETOOTH_FOCUS.device(neighbor.address) : BLUETOOTH_FOCUS.add);
        });
      }
    },
    pair(device: BluetoothDevice) {
      void bluetooth.pair(device.address);
    },
    search() {
      bluetooth.scan();
    },
    turnOn() {
      bluetooth.turnOn();
    },
  };
};

export type BluetoothPane = ReturnType<typeof useBluetoothSettings>;
