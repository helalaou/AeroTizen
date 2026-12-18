import type { BluetoothDevice, BluetoothDeviceKind } from "../../contracts/bluetooth";

// Longest local name AeroTizen keeps for a device.
export const BLUETOOTH_NAME_MAX_LENGTH = 32;

// Bluetooth Core Specification, Assigned Numbers: Class of Device.
const MAJOR_CLASS = { computer: 1, phone: 2, audioVideo: 4, peripheral: 5 } as const;
const PERIPHERAL_DEVICE_MASK = 0x0f;
const PERIPHERAL_INPUT_MASK = 0x30;
const PERIPHERAL_JOYSTICK = 0x01;
const PERIPHERAL_GAMEPAD = 0x02;
const PERIPHERAL_KEYBOARD = 0x10;
const PERIPHERAL_POINTER = 0x20;
const PERIPHERAL_KEYBOARD_POINTER = 0x30;
const AUDIO_VIDEO_DISPLAY_SPEAKER = 0x0f;
const CONTROLLER_NAME = /controller|gamepad|xbox|dualshock|dualsense|gamesir|8bitdo|joy-?con|pro controller/i;
// Samsung TVs advertise names such as "[TV] Living room".
const TV_NAME = /\[TV\]/i;
const ADDRESS = /^[0-9A-F]{2}(?::[0-9A-F]{2}){5}$/;
const ADDRESS_SEPARATOR = /[-:]/g;
const NAME_SEPARATOR = /[\s:_-]/g;

const KIND_ORDER: readonly BluetoothDeviceKind[] = [
  "controller",
  "keyboard",
  "mouse",
  "audio",
  "phone",
  "computer",
  "tv",
  "other",
];

export interface BluetoothClassReading {
  readonly major?: number;
  readonly minor?: number;
  readonly name?: string;
}

// Returns the upper-case colon form, or undefined when the value is not a MAC address.
export const normalizeBluetoothAddress = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const compact = value.trim().replace(ADDRESS_SEPARATOR, "").toUpperCase();
  const address = compact.length === 12 ? (compact.match(/../g) ?? []).join(":") : "";
  return ADDRESS.test(address) ? address : undefined;
};

export const classifyBluetoothDevice = ({
  major,
  minor = 0,
  name = "",
}: BluetoothClassReading): BluetoothDeviceKind => {
  const peripheral = major === MAJOR_CLASS.peripheral;
  const gameDevice =
    (minor & PERIPHERAL_DEVICE_MASK) === PERIPHERAL_JOYSTICK || (minor & PERIPHERAL_DEVICE_MASK) === PERIPHERAL_GAMEPAD;
  if ((peripheral && gameDevice) || CONTROLLER_NAME.test(name)) {
    return "controller";
  }
  if (peripheral) {
    const input = minor & PERIPHERAL_INPUT_MASK;
    if (input === PERIPHERAL_KEYBOARD || input === PERIPHERAL_KEYBOARD_POINTER) {
      return "keyboard";
    }
    return input === PERIPHERAL_POINTER ? "mouse" : "other";
  }
  if (major === MAJOR_CLASS.computer) {
    return "computer";
  }
  if (major === MAJOR_CLASS.phone) {
    return "phone";
  }
  if (major === MAJOR_CLASS.audioVideo) {
    return minor === AUDIO_VIDEO_DISPLAY_SPEAKER || TV_NAME.test(name) ? "tv" : "audio";
  }
  return TV_NAME.test(name) ? "tv" : "other";
};

// Discovery reports nameless devices with their address as the name.
export const isUnnamedBluetoothDevice = ({ name, address }: Pick<BluetoothDevice, "address" | "name">) => {
  const compact = name.replace(NAME_SEPARATOR, "").toUpperCase();
  return !compact || compact === address.replace(ADDRESS_SEPARATOR, "").toUpperCase();
};

const kindRank = (kind: BluetoothDeviceKind) => KIND_ORDER.indexOf(kind);
const byName = (a: BluetoothDevice, b: BluetoothDevice) =>
  a.name.localeCompare(b.name) || a.address.localeCompare(b.address);

// Controllers first, then connected devices, then other kinds and names.
export const sortPairedDevices = (devices: readonly BluetoothDevice[]): readonly BluetoothDevice[] =>
  [...devices].sort(
    (a, b) =>
      Number(b.kind === "controller") - Number(a.kind === "controller") ||
      Number(b.connected) - Number(a.connected) ||
      kindRank(a.kind) - kindRank(b.kind) ||
      byName(a, b),
  );

// Named devices first, controllers leading each group.
export const sortFoundDevices = (devices: readonly BluetoothDevice[]): readonly BluetoothDevice[] =>
  [...devices].sort(
    (a, b) =>
      Number(isUnnamedBluetoothDevice(a)) - Number(isUnnamedBluetoothDevice(b)) ||
      kindRank(a.kind) - kindRank(b.kind) ||
      byName(a, b),
  );
