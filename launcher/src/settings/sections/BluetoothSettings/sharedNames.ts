import type { BluetoothDevice } from "../../../contracts/bluetooth";

// Names given to more than one device in a list. One controller can be listed twice after
// pairing again, under two addresses, so such rows also show the address to tell them apart.
export const sharedNames = (devices: readonly BluetoothDevice[], name: (device: BluetoothDevice) => string) => {
  const seen = new Set<string>();
  const shared = new Set<string>();
  devices.forEach((device) => {
    const key = name(device);
    if (seen.has(key)) {
      shared.add(key);
    }
    seen.add(key);
  });
  return shared;
};
