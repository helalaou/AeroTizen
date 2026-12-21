import type { BluetoothDevice, BluetoothPlatform, BluetoothScanUpdate } from "../contracts/bluetooth";
import { classifyBluetoothDevice } from "../shared/bluetooth/bluetoothDevices";

// Short delays let the preview show busy states without waiting like real hardware.
const PREVIEW_PAIR_DELAY_MS = 1500;
const PREVIEW_UNPAIR_DELAY_MS = 600;
const PREVIEW_SCAN_DURATION_MS = 6000;
const PREVIEW_FOUND_INTERVAL_MS = 900;

interface PreviewDevice {
  readonly address: string;
  readonly major: number;
  readonly minor: number;
  readonly name?: string;
}

// Locally administered addresses that cannot belong to real hardware.
const PAIRED: readonly (PreviewDevice & { readonly connected: boolean })[] = [
  { address: "02:00:00:00:B7:01", name: "Xbox Wireless Controller", major: 5, minor: 2, connected: true },
  { address: "02:00:00:00:B7:02", name: "DualSense Wireless Controller", major: 5, minor: 2, connected: false },
  { address: "02:00:00:00:B7:03", name: "Echo Dot-4HK", major: 4, minor: 5, connected: false },
];
const NEARBY: readonly PreviewDevice[] = [
  { address: "02:00:00:00:B7:21", major: 0, minor: 0 },
  { address: "02:00:00:00:B7:10", name: "GameSir-G7 Pro 8K", major: 5, minor: 0 },
  { address: "02:00:00:00:B7:22", major: 0, minor: 0 },
];

const device = ({ address, name = address, major, minor }: PreviewDevice, paired: boolean, connected: boolean) =>
  Object.freeze<BluetoothDevice>({
    address,
    name,
    kind: classifyBluetoothDevice({ major, minor, name }),
    paired,
    connected,
  });

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// A stateful stand-in for the TV adapter, used by the browser development preview.
export const createPreviewBluetooth = (): BluetoothPlatform => {
  let paired: readonly BluetoothDevice[] = PAIRED.map((item) => device(item, true, item.connected));
  let stopCurrent: (() => void) | undefined;
  const stopScan = () => {
    const stop = stopCurrent;
    stopCurrent = undefined;
    stop?.();
  };
  return {
    state: () => "on",
    setPowered: () => Promise.resolve({ ok: true }),
    listPaired: () => Promise.resolve({ ok: true, devices: paired }),
    async pair(address) {
      stopScan();
      await delay(PREVIEW_PAIR_DELAY_MS);
      const nearby = [...PAIRED, ...NEARBY].find((item) => item.address === address);
      if (!nearby) {
        return { ok: false, reason: "failed" };
      }
      const bonded = device(nearby, true, true);
      paired = [...paired.filter((item) => item.address !== address), bonded];
      return { ok: true, device: bonded };
    },
    async unpair(address) {
      await delay(PREVIEW_UNPAIR_DELAY_MS);
      paired = paired.filter((item) => item.address !== address);
      return { ok: true };
    },
    startScan(onUpdate: (update: BluetoothScanUpdate) => void) {
      stopScan();
      const timers: ReturnType<typeof setTimeout>[] = [];
      let found: readonly BluetoothDevice[] = [];
      const finish = () => {
        timers.forEach((timer) => clearTimeout(timer));
        stopCurrent = undefined;
        onUpdate({ devices: found, scanning: false });
      };
      // Removed sample devices can be found and paired again.
      const nearby = [...PAIRED.filter((item) => !paired.some((bonded) => bonded.address === item.address)), ...NEARBY];
      nearby.forEach((item, index) => {
        timers.push(
          setTimeout(
            () => {
              found = [...found, device(item, false, false)];
              onUpdate({ devices: found, scanning: true });
            },
            (index + 1) * PREVIEW_FOUND_INTERVAL_MS,
          ),
        );
      });
      timers.push(setTimeout(finish, PREVIEW_SCAN_DURATION_MS));
      stopCurrent = finish;
      onUpdate({ devices: found, scanning: true });
    },
    stopScan,
  };
};
