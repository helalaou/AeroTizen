import type { Store } from "../shared/state/createStore";

export type BluetoothDeviceKind = "controller" | "audio" | "keyboard" | "mouse" | "phone" | "computer" | "tv" | "other";

export interface BluetoothDevice {
  // Upper-case MAC address, such as 02:00:00:00:00:01.
  readonly address: string;
  readonly connected: boolean;
  readonly kind: BluetoothDeviceKind;
  // The name the device reports. Unnamed devices report their address.
  readonly name: string;
  readonly paired: boolean;
}

// "unavailable": the TV has no Bluetooth API or the app lacks the privilege.
export type BluetoothAdapterState = "unavailable" | "off" | "on";
export type BluetoothFailure = "unavailable" | "off" | "timeout" | "failed";
export type BluetoothResult<T extends object = object> =
  ({ readonly ok: true } & T) | { readonly ok: false; readonly reason: BluetoothFailure };

export interface BluetoothScanUpdate {
  // Every device seen during this scan, paired or not.
  readonly devices: readonly BluetoothDevice[];
  readonly failed?: BluetoothFailure;
  readonly scanning: boolean;
}

// Native adapter. Methods never throw; failures and missed callbacks resolve as results.
export interface BluetoothPlatform {
  listPaired(): Promise<BluetoothResult<{ readonly devices: readonly BluetoothDevice[] }>>;
  pair(address: string): Promise<BluetoothResult<{ readonly device: BluetoothDevice }>>;
  setPowered(on: boolean): Promise<BluetoothResult>;
  // Reports progress until the scan ends or stopScan runs. A new scan replaces the last.
  startScan(onUpdate: (update: BluetoothScanUpdate) => void): void;
  state(): BluetoothAdapterState;
  stopScan(): void;
  unpair(address: string): Promise<BluetoothResult>;
}

export type BluetoothScanState = "idle" | "scanning" | "done" | "failed";

export interface BluetoothTask {
  readonly address: string;
  readonly failure?: BluetoothFailure;
  readonly status: "busy" | "failed";
}

export interface BluetoothSnapshot {
  readonly adapter: BluetoothAdapterState;
  // Devices found by the current or last scan that are not paired.
  readonly found: readonly BluetoothDevice[];
  readonly paired: readonly BluetoothDevice[];
  // False until the first paired-device list answers.
  readonly pairedLoaded: boolean;
  readonly pairing: BluetoothTask | null;
  readonly power: "idle" | "busy" | "failed";
  readonly removing: BluetoothTask | null;
  readonly scan: BluetoothScanState;
}

export interface BluetoothService extends Store<BluetoothSnapshot> {
  dispose(): void;
  // Both resolve true once the change succeeds.
  pair(address: string): Promise<boolean>;
  scan(): void;
  turnOn(): void;
  unpair(address: string): Promise<boolean>;
  // Keeps the paired list current until the returned function runs; stopping also ends a scan.
  watch(): () => void;
}
