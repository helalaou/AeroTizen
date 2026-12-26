import type { DeviceInfo } from "../contracts/deviceInfo";
import type { IpControlCommand } from "../contracts/ipControl";
import type { InputSource } from "../contracts/launcher";
import type { PlatformOverrides } from "../contracts/platformOverrides";

import { createPreviewBluetooth } from "./createPreviewBluetooth";
import { previewApps } from "./previewApps";
import { previewInputs } from "./previewInputs";

const PREVIEW_PACKAGE_ID = "Preview001";
// Documentation addresses (RFC 5737, RFC 3849) and a locally administered MAC.
const previewDeviceInfo: DeviceInfo = Object.freeze({
  name: '65" Crystal UHD',
  manufacturer: "Samsung",
  model: "UN65DU7200FXZA",
  modelCode: "24_KSUE_UB_T09",
  country: "US",
  firmware: "T-KSUAKUC-1420.4",
  tizenVersion: "9.0",
  build: "TIZEN-PREVIEW",
  buildDate: "2026-05-14",
  cpuArch: "armv7",
  cpuMHz: 1350,
  memory: Object.freeze({ total: 1654726656, available: 686587904 }),
  storage: Object.freeze({ total: 4125884416, available: 1235865600 }),
  panelResolution: Object.freeze({ width: 3840, height: 2160 }),
  connection: "ethernet",
  ipAddress: "192.0.2.24",
  ipv6Address: "2001:db8::24",
  macAddress: "02:00:00:00:00:24",
});
export const createPreviewPlatforms = (
  enabled: () => boolean,
  options: {
    appIcons?: Readonly<Record<string, string | undefined>>;
    missingHdmiPort?: number;
    notifyInput?(source: InputSource): void;
  } = {},
): PlatformOverrides => {
  const inventory = Object.freeze(
    previewApps.map((app) =>
      Object.freeze({
        id: app.id,
        name: app.name,
        iconPath: options.appIcons?.[app.id] ?? app.icon,
        packageId: PREVIEW_PACKAGE_ID,
      }),
    ),
  );
  let learned = false;
  const port = options.missingHdmiPort;
  const ipControl = port
    ? {
        dispose() {},
        request(command: IpControlCommand): Promise<unknown> {
          if (command.action === "learn") {
            const known = learned;
            learned = true;
            return Promise.resolve({ status: known ? "known" : "added", port, ports: [port] });
          }
          if (command.action === "switch") {
            return Promise.resolve({ status: learned && command.port === port ? "switched" : "switchFailed" });
          }
          return Promise.resolve({ status: "listed", ports: learned ? [port] : [] });
        },
      }
    : undefined;
  return {
    deviceInfo: (platform) =>
      enabled()
        ? {
            read(done) {
              done(previewDeviceInfo);
              return () => undefined;
            },
          }
        : platform,
    bluetooth: (platform) => (enabled() ? createPreviewBluetooth() : platform),
    apps: (platform) =>
      enabled()
        ? {
            ...platform,
            cacheInventory: false,
            readInstalled(done) {
              done(inventory);
              return () => undefined;
            },
          }
        : platform,
    inputs: (platform) =>
      enabled()
        ? {
            ...platform,
            ipControl,
            openNative(source, hdmi) {
              if (source.ipControl && ipControl) {
                void hdmi?.selectSource?.().then((success) => {
                  if (success) {
                    options.notifyInput?.(source);
                  }
                });
                return true;
              }
              return platform.openNative(source, hdmi);
            },
            read(done) {
              done(previewInputs);
              return () => undefined;
            },
          }
        : platform,
  };
};
