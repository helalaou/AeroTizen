import type {
  BluetoothAdapterState,
  BluetoothDevice,
  BluetoothFailure,
  BluetoothPlatform,
  BluetoothResult,
  BluetoothScanUpdate,
} from "../../contracts/bluetooth";
import { classifyBluetoothDevice, normalizeBluetoothAddress } from "../../shared/bluetooth/bluetoothDevices";

// Bonding waits for the person to confirm on the controller; other calls answer quickly.
export const BLUETOOTH_PAIR_TIMEOUT_MS = 40_000;
export const BLUETOOTH_CALL_TIMEOUT_MS = 10_000;
// Native discovery ends after about 12 seconds; it restarts until this window closes.
export const BLUETOOTH_SCAN_DURATION_MS = 20_000;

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
  const name = typeof device.name === "string" && device.name.trim() ? device.name.trim() : address;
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

const readDevices = (value: unknown) =>
  (Array.isArray(value) ? value : [])
    .map(readBluetoothDevice)
    .filter((device): device is BluetoothDevice => device !== undefined);

const failure = (reason: BluetoothFailure) => ({ ok: false as const, reason });

export const createBluetoothPlatform = (host: BluetoothHost): BluetoothPlatform => {
  let scan: { readonly id: number; readonly stop: () => void } | undefined;
  let scanId = 0;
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
  const stopNative = () => {
    try {
      adapter()?.stopDiscovery?.(
        () => undefined,
        () => undefined,
      );
    } catch {
      // Discovery may already have ended.
    }
  };
  const stopScan = () => {
    const current = scan;
    scan = undefined;
    current?.stop();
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
          (devices) => done({ ok: true, devices: readDevices(devices).filter((device) => device.paired) }),
          failed,
        );
      }),
    pair(address) {
      // Bonding during discovery fails on some adapters.
      stopScan();
      return call<{ readonly device: BluetoothDevice }>(BLUETOOTH_PAIR_TIMEOUT_MS, (current, done, failed) => {
        if (!current.createBonding) {
          done(failure("failed"));
          return;
        }
        current.createBonding(
          address,
          (device) => {
            const paired = readBluetoothDevice(device);
            done(paired ? { ok: true, device: { ...paired, paired: true } } : failure("failed"));
          },
          failed,
        );
      });
    },
    unpair: (address) =>
      call(BLUETOOTH_CALL_TIMEOUT_MS, (current, done, failed) => {
        if (!current.destroyBonding) {
          done(failure("failed"));
          return;
        }
        current.destroyBonding(address, () => done({ ok: true }), failed);
      }),
    startScan(onUpdate) {
      stopScan();
      const id = ++scanId;
      const found = new Map<string, BluetoothDevice>();
      let finished = false;
      const publish = (update: Omit<BluetoothScanUpdate, "devices">) =>
        onUpdate({ ...update, devices: [...found.values()] });
      const end = (failed?: BluetoothFailure) => {
        if (finished) {
          return;
        }
        finished = true;
        host.clearTimeout(windowTimer);
        if (scan?.id === id) {
          scan = undefined;
        }
        stopNative();
        publish(failed ? { scanning: false, failed } : { scanning: false });
      };
      // Devices found before an error still count as a finished search.
      const failed = () => {
        if (found.size) {
          end();
          return;
        }
        end(state() === "off" ? "off" : "failed");
      };
      const discover = () => {
        const current = adapter();
        if (!current?.discoverDevices) {
          end(current ? "failed" : "unavailable");
          return;
        }
        try {
          current.discoverDevices(
            {
              onstarted: () => undefined,
              ondevicefound(device) {
                const reading = readBluetoothDevice(device);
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
                readDevices(devices).forEach((device) => found.set(device.address, device));
                publish({ scanning: true });
                // Native discovery is short; keep searching for the rest of the window.
                host.setTimeout(() => {
                  if (!finished) {
                    discover();
                  }
                }, 0);
              },
            },
            failed,
          );
        } catch {
          failed();
        }
      };
      const windowTimer = host.setTimeout(() => end(), BLUETOOTH_SCAN_DURATION_MS);
      scan = { id, stop: () => end() };
      publish({ scanning: true });
      discover();
    },
    stopScan,
  };
};
