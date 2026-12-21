import type {
  BluetoothAdapterState,
  BluetoothDevice,
  BluetoothFailure,
  BluetoothPlatform,
  BluetoothResult,
  BluetoothScanUpdate,
} from "../../contracts/bluetooth";
import {
  classifyBluetoothDevice,
  isUnnamedBluetoothDevice,
  normalizeBluetoothAddress,
} from "../../shared/bluetooth/bluetoothDevices";

// Bonding waits for the person to confirm on the controller; other calls answer quickly.
export const BLUETOOTH_PAIR_TIMEOUT_MS = 40_000;
export const BLUETOOTH_CALL_TIMEOUT_MS = 10_000;
// Native discovery ends after about 12 seconds; it restarts until this window closes.
export const BLUETOOTH_SCAN_DURATION_MS = 20_000;
// A restart can be refused while the last discovery winds down; it is retried after this.
export const BLUETOOTH_SCAN_RETRY_MS = 1000;
// Bonding waits at most this long for discovery to stop.
export const BLUETOOTH_STOP_TIMEOUT_MS = 2000;

type ErrorCallback = (error?: unknown) => void;

interface TizenBluetoothDevice {
  readonly address?: unknown;
  readonly deviceClass?: { readonly major?: unknown; readonly minor?: unknown } | null;
  readonly isACLConnected?: unknown;
  readonly isBonded?: unknown;
  readonly isConnected?: unknown;
  readonly name?: unknown;
}

interface DiscoveryCallbacks {
  ondevicedisappeared(address: string): void;
  ondevicefound(device: TizenBluetoothDevice): void;
  onfinished(devices: readonly TizenBluetoothDevice[]): void;
  onstarted(): void;
}

interface TizenBluetoothAdapter {
  createBonding?(address: string, done: (device: TizenBluetoothDevice) => void, failed: ErrorCallback): void;
  destroyBonding?(address: string, done: () => void, failed: ErrorCallback): void;
  discoverDevices?(callbacks: DiscoveryCallbacks, failed: ErrorCallback): void;
  getKnownDevices?(done: (devices: readonly TizenBluetoothDevice[]) => void, failed: ErrorCallback): void;
  readonly powered?: unknown;
  setPowered?(on: boolean, done: () => void, failed: ErrorCallback): void;
  stopDiscovery?(done?: () => void, failed?: ErrorCallback): void;
}

export interface BluetoothHost {
  clearTimeout(id: number): void;
  setTimeout(callback: () => void, delay: number): number;
  tizen?: { bluetooth?: { getDefaultAdapter?(): TizenBluetoothAdapter } } | null;
}

const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

// Returns undefined for records without a valid address.
export const readBluetoothDevice = (value: unknown): BluetoothDevice | undefined => {
  if (!value || typeof value !== "object") {
    return undefined;
  }
  const device = value as TizenBluetoothDevice;
  const address = normalizeBluetoothAddress(device.address);
  if (!address) {
    return undefined;
  }
  const reported = typeof device.name === "string" ? device.name.trim() : "";
  // Nameless devices often report their address, in any case or separator, as the name.
  const name = isUnnamedBluetoothDevice({ name: reported, address }) ? address : reported;
  const deviceClass = device.deviceClass && typeof device.deviceClass === "object" ? device.deviceClass : undefined;
  return {
    address,
    name,
    kind: classifyBluetoothDevice({ major: number(deviceClass?.major), minor: number(deviceClass?.minor), name }),
    paired: device.isBonded === true,
    // Older firmware names the connection flag isACLConnected.
    connected: device.isConnected === true || device.isACLConnected === true,
  };
};

const readDevices = (value: unknown, remember?: (device: unknown, reading: BluetoothDevice) => void) =>
  (Array.isArray(value) ? value : []).reduce<BluetoothDevice[]>((devices, item) => {
    const reading = readBluetoothDevice(item);
    if (reading) {
      remember?.(item, reading);
      devices.push(reading);
    }
    return devices;
  }, []);

const failure = (reason: BluetoothFailure) => ({ ok: false as const, reason });

export const createBluetoothPlatform = (host: BluetoothHost): BluetoothPlatform => {
  let scan: { readonly id: number; readonly stop: () => Promise<void> } | undefined;
  let scanId = 0;
  // Native calls get the address as the adapter spelled it; the rest of the launcher uses the normal form.
  const nativeAddresses = new Map<string, string>();
  const remember = (item: unknown, reading: BluetoothDevice) => {
    const raw = (item as TizenBluetoothDevice).address;
    if (typeof raw === "string") {
      nativeAddresses.set(reading.address, raw.trim());
    }
  };
  const read = (item: unknown) => {
    const reading = readBluetoothDevice(item);
    if (reading) {
      remember(item, reading);
    }
    return reading;
  };
  const nativeAddress = (address: string) => nativeAddresses.get(address) ?? address;
  const adapter = (): TizenBluetoothAdapter | undefined => {
    try {
      return host.tizen?.bluetooth?.getDefaultAdapter?.() ?? undefined;
    } catch {
      // A missing privilege throws SecurityError.
      return undefined;
    }
  };
  const state = (): BluetoothAdapterState => {
    const current = adapter();
    if (!current) {
      return "unavailable";
    }
    return current.powered === true ? "on" : "off";
  };
  // Runs one native call and settles once: on its callback, its error or the timeout.
  const call = <T extends object>(
    timeoutMs: number,
    start: (current: TizenBluetoothAdapter, done: (result: BluetoothResult<T>) => void, failed: ErrorCallback) => void,
  ) =>
    new Promise<BluetoothResult<T>>((resolve) => {
      const current = adapter();
      if (!current) {
        resolve(failure("unavailable"));
        return;
      }
      let settled = false;
      const timer = host.setTimeout(() => finish(failure("timeout")), timeoutMs);
      const finish = (result: BluetoothResult<T>) => {
        if (!settled) {
          settled = true;
          host.clearTimeout(timer);
          resolve(result);
        }
      };
      try {
        start(current, finish, () => finish(failure(state() === "off" ? "off" : "failed")));
      } catch {
        finish(failure("failed"));
      }
    });
  // Resolves once the adapter confirms, refuses, or stays silent past the stop timeout.
  const stopNative = () =>
    new Promise<void>((resolve) => {
      let settled = false;
      const timer = host.setTimeout(() => settle(), BLUETOOTH_STOP_TIMEOUT_MS);
      const settle = () => {
        if (!settled) {
          settled = true;
          host.clearTimeout(timer);
          resolve();
        }
      };
      try {
        const current = adapter();
        if (!current?.stopDiscovery) {
          settle();
          return;
        }
        current.stopDiscovery(settle, settle);
      } catch {
        // Discovery may already have ended.
        settle();
      }
    });
  // Returns how the native stop went; nothing to wait for when no scan was running.
  const stopScan = () => {
    const current = scan;
    scan = undefined;
    return current ? current.stop() : Promise.resolve();
  };
  return {
    state,
    setPowered: (on) =>
      call(BLUETOOTH_CALL_TIMEOUT_MS, (current, done, failed) => {
        if (!current.setPowered) {
          done(failure("failed"));
          return;
        }
        current.setPowered(on, () => done({ ok: true }), failed);
      }),
    listPaired: () =>
      call<{ readonly devices: readonly BluetoothDevice[] }>(BLUETOOTH_CALL_TIMEOUT_MS, (current, done, failed) => {
        if (!current.getKnownDevices) {
          done(failure("failed"));
          return;
        }
        current.getKnownDevices(
          (devices) => done({ ok: true, devices: readDevices(devices, remember).filter((device) => device.paired) }),
          failed,
        );
      }),
    pair(address) {
      const bond = () =>
        call<{ readonly device: BluetoothDevice }>(BLUETOOTH_PAIR_TIMEOUT_MS, (current, done, failed) => {
          if (!current.createBonding) {
            done(failure("failed"));
            return;
          }
          current.createBonding(
            nativeAddress(address),
            (device) => {
              // Some firmware answers without a readable device; the bond still succeeded.
              const paired = read(device) ?? {
                address,
                name: address,
                kind: "other" as const,
                paired: true,
                connected: false,
              };
              done({ ok: true, device: { ...paired, address, paired: true } });
            },
            failed,
          );
        });
      // Bonding during discovery fails on some adapters, so wait for a running scan to stop.
      return scan ? stopScan().then(bond) : bond();
    },
    unpair: (address) =>
      call(BLUETOOTH_CALL_TIMEOUT_MS, (current, done, failed) => {
        if (!current.destroyBonding) {
          done(failure("failed"));
          return;
        }
        current.destroyBonding(nativeAddress(address), () => done({ ok: true }), failed);
      }),
    startScan(onUpdate) {
      void stopScan();
      const id = ++scanId;
      const found = new Map<string, BluetoothDevice>();
      let finished = false;
      // True once native discovery has run to its end at least once in this scan.
      let restarted = false;
      let restartTimer: number | undefined;
      const publish = (update: Omit<BluetoothScanUpdate, "devices">) =>
        onUpdate({ ...update, devices: [...found.values()] });
      const end = (failed?: BluetoothFailure) => {
        if (finished) {
          return Promise.resolve();
        }
        finished = true;
        host.clearTimeout(windowTimer);
        if (restartTimer !== undefined) {
          host.clearTimeout(restartTimer);
        }
        if (scan?.id === id) {
          scan = undefined;
        }
        const stopped = stopNative();
        publish(failed ? { scanning: false, failed } : { scanning: false });
        return stopped;
      };
      const restart = (delay: number) => {
        restartTimer = host.setTimeout(() => {
          restartTimer = undefined;
          if (!finished) {
            discover();
          }
        }, delay);
      };
      const failed = () => {
        if (finished) {
          return;
        }
        // A restart refused while the last round winds down is tried again within the window.
        if (restarted && state() === "on") {
          restart(BLUETOOTH_SCAN_RETRY_MS);
          return;
        }
        // Devices found before an error still count as a finished search.
        if (found.size) {
          void end();
          return;
        }
        void end(state() === "off" ? "off" : "failed");
      };
      const discover = () => {
        const current = adapter();
        if (!current?.discoverDevices) {
          void end(current ? "failed" : "unavailable");
          return;
        }
        try {
          current.discoverDevices(
            {
              onstarted: () => undefined,
              ondevicefound(device) {
                const reading = read(device);
                if (reading && !finished) {
                  found.set(reading.address, reading);
                  publish({ scanning: true });
                }
              },
              ondevicedisappeared(address) {
                const key = normalizeBluetoothAddress(address);
                if (key && !finished && found.delete(key)) {
                  publish({ scanning: true });
                }
              },
              onfinished(devices) {
                if (finished) {
                  return;
                }
                readDevices(devices, remember).forEach((device) => found.set(device.address, device));
                publish({ scanning: true });
                // Native discovery is short; keep searching for the rest of the window.
                restarted = true;
                restart(0);
              },
            },
            failed,
          );
        } catch {
          failed();
        }
      };
      const windowTimer = host.setTimeout(() => void end(), BLUETOOTH_SCAN_DURATION_MS);
      scan = { id, stop: () => end() };
      publish({ scanning: true });
      discover();
    },
    stopScan() {
      void stopScan();
    },
  };
};
