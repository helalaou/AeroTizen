import type { DeviceCapacity, DeviceConnection, DeviceInfo } from "../../../contracts/deviceInfo";
import { FIXED_NAMES } from "../../../shared/fixedNames";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import type { Translate } from "../../../shared/i18n/createTranslations";

const BYTES_PER_GB = 1e9;
const MHZ_PER_GHZ = 1000;
const GB_DECIMALS = 1;
const GHZ_DECIMALS = 2;
const PART_SEPARATOR = " · ";
const RESOLUTION_SEPARATOR = " × ";
// Common names for panel sizes, from the largest. These are product terms, so they stay untranslated.
const RESOLUTION_NAMES: readonly (readonly [number, number, string])[] = [
  [7680, 4320, "8K"],
  [3840, 2160, "4K"],
  [2560, 1440, "QHD"],
  [1920, 1080, "Full HD"],
  [1280, 720, "HD"],
];
const ARCHITECTURES: Readonly<Record<string, string>> = {
  aarch64: "ARM64",
  arm64: "ARM64",
  armv7: "ARMv7",
  armv7l: "ARMv7",
  armv8: "ARMv8",
  x86: "x86",
  x86_64: "x86-64",
};

export type TvInfoGroupId = "tv" | "software" | "hardware" | "network";

export interface TvInfoRow {
  readonly key: string;
  readonly label: string;
  // Network identifiers stay masked until the viewer asks to see them.
  readonly private?: boolean;
  // Used share from 0 to 1, drawn as a usage bar.
  readonly usage?: number;
  readonly value: string;
}

export interface TvInfoGroup {
  readonly id: TvInfoGroupId;
  readonly rows: readonly TvInfoRow[];
  readonly title: MessageKey;
}

interface RowDefinition {
  readonly key: string;
  readonly label: MessageKey;
  readonly private?: boolean;
  readonly usage?: number;
  readonly value: string | undefined;
}

const gigabytes = (bytes: number) => (bytes / BYTES_PER_GB).toFixed(GB_DECIMALS);

const capacityRow = (key: string, label: MessageKey, value: DeviceCapacity | undefined, t: Translate) =>
  value
    ? {
        key,
        label,
        value: t("settings.tv.capacity", { free: gigabytes(value.available), total: gigabytes(value.total) }),
        usage: (value.total - value.available) / value.total,
      }
    : { key, label, value: undefined };

const resolutionLabel = ({ width, height }: { width: number; height: number }) => {
  const size = width + RESOLUTION_SEPARATOR + height;
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const name = RESOLUTION_NAMES.find(([w, h]) => long >= w && short >= h * 0.9);
  return name ? `${size} (${name[2]})` : size;
};

const processor = ({ cpuArch, cpuMHz }: DeviceInfo, t: Translate) => {
  const parts = [
    cpuArch && (ARCHITECTURES[cpuArch.toLowerCase()] ?? cpuArch),
    // Number() drops trailing zeros: 1350 MHz reads as 1.35 GHz and 1000 MHz as 1 GHz.
    cpuMHz && t("settings.tv.gigahertz", { value: String(Number((cpuMHz / MHZ_PER_GHZ).toFixed(GHZ_DECIMALS))) }),
  ].filter(Boolean);
  return parts.length ? parts.join(PART_SEPARATOR) : undefined;
};

const connectionLabel = (connection: DeviceConnection, t: Translate) => {
  if (connection === "wifi") {
    return FIXED_NAMES.wifi;
  }
  return t(connection === "ethernet" ? "network.ethernet" : "network.offline");
};

const definitions = (info: DeviceInfo, t: Translate): Readonly<Record<TvInfoGroupId, readonly RowDefinition[]>> => ({
  tv: [
    { key: "name", label: "settings.tv.name", value: info.name },
    { key: "manufacturer", label: "settings.tv.manufacturer", value: info.manufacturer },
    { key: "model", label: "settings.tv.model", value: info.model },
    { key: "modelCode", label: "settings.tv.modelCode", value: info.modelCode },
    { key: "country", label: "settings.tv.country", value: info.country },
  ],
  software: [
    { key: "firmware", label: "settings.tv.firmware", value: info.firmware },
    { key: "tizenVersion", label: "settings.tv.tizenVersion", value: info.tizenVersion },
    { key: "build", label: "settings.tv.build", value: info.build },
    { key: "buildDate", label: "settings.tv.buildDate", value: info.buildDate },
  ],
  hardware: [
    { key: "processor", label: "settings.tv.processor", value: processor(info, t) },
    capacityRow("memory", "settings.tv.memory", info.memory, t),
    capacityRow("storage", "settings.tv.storage", info.storage, t),
    {
      key: "panelResolution",
      label: "settings.tv.panelResolution",
      value: info.panelResolution && resolutionLabel(info.panelResolution),
    },
  ],
  network: [
    {
      key: "connection",
      label: "settings.tv.connection",
      value: info.connection && connectionLabel(info.connection, t),
    },
    {
      key: "wifiName",
      label: "settings.tv.wifiName",
      value: info.connection === "wifi" ? info.wifiName : undefined,
      private: true,
    },
    { key: "ipAddress", label: "settings.tv.ipAddress", value: info.ipAddress, private: true },
    { key: "ipv6Address", label: "settings.tv.ipv6Address", value: info.ipv6Address, private: true },
    { key: "macAddress", label: "settings.tv.macAddress", value: info.macAddress, private: true },
  ],
});

const GROUPS: readonly { readonly id: TvInfoGroupId; readonly title: MessageKey }[] = [
  { id: "tv", title: "settings.tv.groupTv" },
  { id: "software", title: "settings.tv.groupSoftware" },
  { id: "hardware", title: "settings.tv.groupHardware" },
  { id: "network", title: "settings.tv.groupNetwork" },
];

// Rows without a value are omitted; a group may end up empty.
export const tvInfoGroups = (info: DeviceInfo, t: Translate): readonly TvInfoGroup[] => {
  const rows = definitions(info, t);
  return GROUPS.map(({ id, title }) => ({
    id,
    title,
    rows: rows[id]
      .filter((row): row is RowDefinition & { value: string } => Boolean(row.value))
      .map((row) => ({ ...row, label: t(row.label) })),
  }));
};
