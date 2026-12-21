import type {
  BluetoothDevice,
  BluetoothPlatform,
  BluetoothScanUpdate,
  BluetoothService,
  BluetoothSnapshot,
} from "../contracts/bluetooth";
import { isUnnamedBluetoothDevice, sortFoundDevices, sortPairedDevices } from "../shared/bluetooth/bluetoothDevices";
import { createStore } from "../shared/state/createStore";

// Controllers connect without a launcher action, so the open page polls their state.
export const BLUETOOTH_REFRESH_INTERVAL_MS = 3000;
const GAMEPAD_EVENTS = ["gamepadconnected", "gamepaddisconnected"] as const;

type Events = Pick<Window, "addEventListener" | "removeEventListener">;
type Timers = Pick<Window, "setInterval" | "clearInterval">;

const INITIAL: BluetoothSnapshot = Object.freeze({
  adapter: "unavailable",
  found: Object.freeze([]),
  paired: Object.freeze([]),
  pairedLoaded: false,
  pairing: null,
  power: "idle",
  removing: null,
  scan: "idle",
});

const sameDevices = (a: readonly BluetoothDevice[], b: readonly BluetoothDevice[]) =>
  a.length === b.length &&
  a.every(
    (device, index) =>
      device.address === b[index].address &&
      device.name === b[index].name &&
      device.kind === b[index].kind &&
      device.connected === b[index].connected &&
      device.paired === b[index].paired,
  );

const unpaired = (devices: readonly BluetoothDevice[], paired: readonly BluetoothDevice[]) => {
  const pairedAddresses = new Set(paired.map((device) => device.address));
  return sortFoundDevices(devices.filter((device) => !device.paired && !pairedAddresses.has(device.address)));
};

export const createBluetoothService = ({
  platform,
  timers,
  events,
}: {
  events?: Events;
  platform: BluetoothPlatform;
  timers: Timers;
}): BluetoothService => {
  const store = createStore<BluetoothSnapshot>({ ...INITIAL, adapter: platform.state() });
  let disposed = false;
  let watchers = 0;
  let interval: number | undefined;
  let scanned: readonly BluetoothDevice[] = [];
  let listing = false;
  // Bumped by every pair, unpair and page exit, so answers started before it are dropped.
  let revision = 0;
  let scanToken = 0;
  const update = (patch: Partial<BluetoothSnapshot>) => {
    if (disposed) {
      return;
    }
    const before = store.getSnapshot();
    const paired = patch.paired && sameDevices(patch.paired, before.paired) ? before.paired : patch.paired;
    const found = patch.found && sameDevices(patch.found, before.found) ? before.found : patch.found;
    const next = { ...before, ...patch, paired: paired ?? before.paired, found: found ?? before.found };
    const changed = (Object.keys(next) as (keyof BluetoothSnapshot)[]).some((key) => next[key] !== before[key]);
    if (changed) {
      store.set(Object.freeze(next));
    }
  };
  const refresh = () => {
    const adapter = platform.state();
    if (adapter !== "on") {
      // Turning Bluetooth off elsewhere ends any search.
      platform.stopScan();
      update({ adapter, pairedLoaded: true });
      return;
    }
    update({ adapter });
    if (listing) {
      return;
    }
    listing = true;
    const started = revision;
    void platform.listPaired().then((result) => {
      listing = false;
      if (started !== revision) {
        // A pair or unpair finished while this list was read; it may not include the change.
        if (watchers > 0) {
          refresh();
        }
        return;
      }
      if (!result.ok) {
        update({ pairedLoaded: true, adapter: platform.state() });
        return;
      }
      const paired = sortPairedDevices(result.devices);
      update({ paired, pairedLoaded: true, found: unpaired(scanned, paired) });
    });
  };
  const onScan = (token: number, { devices, scanning, failed }: BluetoothScanUpdate) => {
    // Answers from a scan the page already left, or replaced, are dropped.
    if (token !== scanToken) {
      return;
    }
    scanned = devices;
    let scan: BluetoothSnapshot["scan"] = "done";
    if (scanning) {
      scan = "scanning";
    } else if (failed) {
      scan = "failed";
    }
    update({ scan, found: unpaired(devices, store.getSnapshot().paired) });
  };
  const stopWatching = () => {
    if (interval !== undefined) {
      timers.clearInterval(interval);
      interval = undefined;
    }
    GAMEPAD_EVENTS.forEach((name) => events?.removeEventListener(name, refresh));
    // The next visit starts fresh: nearby devices may have left pairing mode by then.
    revision += 1;
    scanToken += 1;
    platform.stopScan();
    scanned = [];
    const { pairing } = store.getSnapshot();
    update({
      found: [],
      scan: "idle",
      pairing: pairing?.status === "busy" ? pairing : null,
    });
  };
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    watch() {
      if (disposed) {
        return () => undefined;
      }
      watchers += 1;
      if (watchers === 1) {
        refresh();
        interval = timers.setInterval(refresh, BLUETOOTH_REFRESH_INTERVAL_MS);
        GAMEPAD_EVENTS.forEach((name) => events?.addEventListener(name, refresh));
      }
      let stopped = false;
      return () => {
        if (stopped) {
          return;
        }
        stopped = true;
        watchers -= 1;
        if (watchers === 0) {
          stopWatching();
        }
      };
    },
    turnOn() {
      if (store.getSnapshot().power === "busy") {
        return;
      }
      update({ power: "busy" });
      void platform.setPowered(true).then((result) => {
        update({ power: result.ok ? "idle" : "failed" });
        refresh();
      });
    },
    scan() {
      const { adapter, pairing, scan } = store.getSnapshot();
      // A new scan would stop discovery under a bonding in progress.
      if (scan === "scanning" || adapter !== "on" || pairing?.status === "busy") {
        return;
      }
      scanned = [];
      const token = ++scanToken;
      update({ found: [], pairing: null, scan: "scanning" });
      platform.startScan((result) => onScan(token, result));
    },
    async pair(address) {
      if (store.getSnapshot().pairing?.status === "busy") {
        return false;
      }
      update({ pairing: { address, status: "busy" } });
      const result = await platform.pair(address);
      if (!result.ok) {
        update({ pairing: { address, status: "failed", failure: result.reason } });
        return false;
      }
      revision += 1;
      // Some adapters answer with only the address; keep what the scan knew about the device.
      const seen = scanned.find((device) => device.address === address);
      const bonded =
        seen && isUnnamedBluetoothDevice(result.device)
          ? { ...result.device, name: seen.name, kind: seen.kind }
          : result.device;
      const paired = sortPairedDevices([
        ...store.getSnapshot().paired.filter((device) => device.address !== address),
        bonded,
      ]);
      scanned = scanned.filter((device) => device.address !== address);
      update({ pairing: null, paired, found: unpaired(scanned, paired) });
      refresh();
      return true;
    },
    async unpair(address) {
      if (store.getSnapshot().removing?.status === "busy") {
        return false;
      }
      update({ removing: { address, status: "busy" } });
      const result = await platform.unpair(address);
      if (!result.ok) {
        update({ removing: { address, status: "failed", failure: result.reason } });
        return false;
      }
      revision += 1;
      const paired = store.getSnapshot().paired.filter((device) => device.address !== address);
      update({ removing: null, paired, found: unpaired(scanned, paired) });
      refresh();
      return true;
    },
    dispose() {
      disposed = true;
      watchers = 0;
      stopWatching();
    },
  };
};
