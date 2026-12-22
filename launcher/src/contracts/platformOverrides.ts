import type { AppsPlatform } from "./apps";
import type { BluetoothPlatform } from "./bluetooth";
import type { DeviceInfoSource } from "./deviceInfo";
import type { InputsPlatform } from "./inputs";
import type { NativeNavigation } from "./nativeNavigation";

// Composition can supply adapters without coupling services to a browser or TV.
export interface PlatformOverrides {
  apps?(platform: AppsPlatform): AppsPlatform;
  bluetooth?(platform: BluetoothPlatform): BluetoothPlatform;
  deviceInfo?(platform: DeviceInfoSource): DeviceInfoSource;
  inputs?(platform: InputsPlatform): InputsPlatform;
  nativeNavigation?(platform: NativeNavigation): NativeNavigation;
}
