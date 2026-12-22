import type {
  DeviceCapacity,
  DeviceConnection,
  DeviceInfo,
  DeviceInfoSource,
  DeviceResolution,
} from "../../contracts/deviceInfo";

const HTTP_OK = 200;
// The TV's local REST API answers on loopback only.
const DEVICE_API_URL = "http://127.0.0.1:8001/api/v2/";
const DEVICE_API_TIMEOUT_MS = 3000;
const UNKNOWN_VALUE = /^unknown$/i;
const BUILD_DATE = /^(\d{4})-?(\d{2})-?(\d{2})(?:$|[^\d])/;
const RESOLUTION = /^(\d{2,5})\s*[x×]\s*(\d{2,5})$/i;
const COUNTRY_CODE = /^[a-z]{2}$/i;
const HTML_ENTITY = /&(#x[\da-f]+|#\d+|[a-z]+);/gi;
const HTML_ENTITIES: Readonly<Record<string, string>> = { amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' };
const MAX_CODE_POINT = 0x10ffff;
const CAPABILITIES = {
  buildDate: "http://tizen.org/system/build.date",
  buildString: "http://tizen.org/system/build.string",
  cpuArch: "http://tizen.org/feature/platform.core.cpu.arch",
  cpuFrequency: "http://tizen.org/feature/platform.core.cpu.frequency",
  manufacturer: "http://tizen.org/system/manufacturer",
  modelName: "http://tizen.org/system/model_name",
  platformVersion: "http://tizen.org/feature/platform.version",
} as const;
const NETWORK_TYPES: Readonly<Record<string, DeviceConnection>> = {
  ETHERNET: "ethernet",
  NONE: "none",
  WIFI: "wifi",
};
const ETHERNET_CONNECTED = "CONNECTED";
const INTERNAL_STORAGE = "INTERNAL";

type SystemInfoProperty = "ETHERNET_NETWORK" | "NETWORK" | "STORAGE" | "WIFI_NETWORK";
type DeviceInfoRequest = Pick<
  XMLHttpRequest,
  "abort" | "onerror" | "onload" | "ontimeout" | "open" | "responseText" | "send" | "status" | "timeout"
>;

interface DeviceSystemInfo {
  getAvailableMemory?(): unknown;
  getCapability?(key: string): unknown;
  getPropertyValue?(property: SystemInfoProperty, done: (value: unknown) => void, failed: () => void): void;
  getTotalMemory?(): unknown;
}

interface DeviceInfoHost {
  tizen?: { systeminfo?: DeviceSystemInfo } | null;
  webapis?: { productinfo?: { getFirmware?(): unknown } };
  XMLHttpRequest?: new () => DeviceInfoRequest;
}

// Raw SystemInfo replies, kept until every network property has answered.
interface NetworkRecords {
  readonly ethernet?: unknown;
  readonly network?: unknown;
  readonly wifi?: unknown;
}

type Fields = Record<string, unknown>;

const record = (value: unknown): Fields | undefined =>
  value && typeof value === "object" ? (value as Fields) : undefined;

const decodeHtml = (text: string) =>
  text.replace(HTML_ENTITY, (entity, code: string) => {
    if (code[0] !== "#") {
      return HTML_ENTITIES[code.toLowerCase()] ?? entity;
    }
    const hex = code[1] === "x" || code[1] === "X";
    const point = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point > 0 && point <= MAX_CODE_POINT ? String.fromCodePoint(point) : entity;
  });

const text = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = decodeHtml(value).trim();
  return trimmed && !UNKNOWN_VALUE.test(trimmed) ? trimmed : undefined;
};

const positiveNumber = (value: unknown): number | undefined => {
  const number = typeof value === "string" ? parseFloat(value) : value;
  return typeof number === "number" && Number.isFinite(number) && number > 0 ? number : undefined;
};

const capacity = (total: unknown, available: unknown): DeviceCapacity | undefined => {
  const totalBytes = positiveNumber(total);
  if (totalBytes === undefined || typeof available !== "number" || !Number.isFinite(available)) {
    return undefined;
  }
  return available >= 0 && available <= totalBytes ? { available, total: totalBytes } : undefined;
};

const formatBuildDate = (value: unknown): string | undefined => {
  const match = BUILD_DATE.exec(text(value) ?? "");
  if (!match) {
    return undefined;
  }
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? match[1] + "-" + match[2] + "-" + match[3] : undefined;
};

const resolution = (value: unknown): DeviceResolution | undefined => {
  const match = RESOLUTION.exec(text(value) ?? "");
  return match ? { width: Number(match[1]), height: Number(match[2]) } : undefined;
};

const country = (value: unknown) => {
  const code = text(value);
  return code && COUNTRY_CODE.test(code) ? code.toUpperCase() : undefined;
};

// Drops missing values so merged readings keep earlier answers.
const defined = (fields: DeviceInfo): DeviceInfo =>
  Object.keys(fields).reduce<Fields>((result, key) => {
    const value = (fields as Fields)[key];
    return value === undefined ? result : { ...result, [key]: value };
  }, {});

const connectionOf = ({ network, ethernet }: NetworkRecords): DeviceConnection | undefined => {
  const type = record(network)?.networkType;
  const named = typeof type === "string" ? NETWORK_TYPES[type] : undefined;
  if (named) {
    return named;
  }
  return record(ethernet)?.status === ETHERNET_CONNECTED ? "ethernet" : undefined;
};

const networkInfo = (records: NetworkRecords): DeviceInfo => {
  const connection = connectionOf(records);
  const ethernet = record(records.ethernet);
  const wifi = record(records.wifi);
  const active = connection === "wifi" ? wifi : ethernet;
  return defined({
    connection,
    wifiName: connection === "wifi" ? text(wifi?.ssid) : undefined,
    ipAddress: connection === "none" ? undefined : text(active?.ipAddress),
    ipv6Address: connection === "none" ? undefined : text(active?.ipv6Address),
    macAddress: text(active?.macAddress) ?? text(ethernet?.macAddress),
  });
};

const storageInfo = (value: unknown): DeviceInfo => {
  const units = record(value)?.units;
  const internal = Array.isArray(units) ? units.map(record).find((unit) => unit?.type === INTERNAL_STORAGE) : undefined;
  return defined({ storage: capacity(internal?.capacity, internal?.availableCapacity) });
};

const deviceApiInfo = (value: unknown, current: DeviceInfo): DeviceInfo => {
  const device = record(record(value)?.device);
  return defined({
    name: text(device?.name),
    model: current.model === undefined ? text(device?.modelName) : undefined,
    modelCode: text(device?.model),
    firmware: current.firmware === undefined ? text(device?.firmwareVersion) : undefined,
    panelResolution: resolution(device?.resolution),
    country: country(device?.countryCode),
  });
};

const attempt = <T>(read: () => T): T | undefined => {
  try {
    return read();
  } catch {
    return undefined;
  }
};

export const createDeviceInfoPlatform = (host: DeviceInfoHost): DeviceInfoSource => ({
  read(done) {
    const system = host.tizen?.systeminfo;
    const capability = (key: string) => attempt(() => system?.getCapability?.(key));
    let cancelled = false;
    // Synchronous facts form the first reading; each later answer adds to it.
    // The TV provides webapis itself, so firmware needs no $WEBAPIS script. Without it the row is left out.
    let info: DeviceInfo = defined({
      manufacturer: text(capability(CAPABILITIES.manufacturer)),
      model: text(capability(CAPABILITIES.modelName)),
      firmware: text(attempt(() => host.webapis?.productinfo?.getFirmware?.())),
      tizenVersion: text(capability(CAPABILITIES.platformVersion)),
      build: text(capability(CAPABILITIES.buildString)),
      buildDate: formatBuildDate(capability(CAPABILITIES.buildDate)),
      cpuArch: text(capability(CAPABILITIES.cpuArch)),
      cpuMHz: positiveNumber(capability(CAPABILITIES.cpuFrequency)),
      memory: capacity(
        attempt(() => system?.getTotalMemory?.()),
        attempt(() => system?.getAvailableMemory?.()),
      ),
    });
    let records: NetworkRecords = {};
    // Kept apart from the other facts: a reply can change the connection, so the whole group is replaced.
    let network: DeviceInfo = {};
    let request: DeviceInfoRequest | undefined;
    const merge = (fields: DeviceInfo) => {
      if (cancelled || Object.keys(fields).length === 0) {
        return;
      }
      info = { ...info, ...fields };
      done({ ...info, ...network });
    };
    const readProperty = (property: SystemInfoProperty, reply: (value: unknown) => void) => {
      try {
        if (!system?.getPropertyValue) {
          return;
        }
        system.getPropertyValue(property, reply, () => reply(undefined));
      } catch {
        // A missing privilege or property leaves the other readings in place.
      }
    };
    const readNetwork = (property: SystemInfoProperty, part: keyof NetworkRecords) =>
      readProperty(property, (value) => {
        if (cancelled) {
          return;
        }
        records = { ...records, [part]: value };
        network = networkInfo(records);
        done({ ...info, ...network });
      });
    const readDeviceApi = () => {
      // The local TV API exists only on the TV; browser previews skip the request.
      if (!host.tizen || !host.XMLHttpRequest) {
        return;
      }
      try {
        const xhr = new host.XMLHttpRequest();
        request = xhr;
        const finish = (fields: DeviceInfo) => {
          if (request === xhr) {
            request = undefined;
            merge(fields);
          }
        };
        xhr.open("GET", DEVICE_API_URL);
        xhr.timeout = DEVICE_API_TIMEOUT_MS;
        xhr.onerror = xhr.ontimeout = () => finish({});
        xhr.onload = () => {
          const reply = xhr.status === HTTP_OK ? attempt(() => JSON.parse(xhr.responseText) as unknown) : undefined;
          finish(deviceApiInfo(reply, info));
        };
        xhr.send();
      } catch {
        request = undefined;
      }
    };
    done(info);
    readProperty("STORAGE", (value) => merge(storageInfo(value)));
    readNetwork("NETWORK", "network");
    readNetwork("ETHERNET_NETWORK", "ethernet");
    readNetwork("WIFI_NETWORK", "wifi");
    readDeviceApi();
    return () => {
      cancelled = true;
      const pending = request;
      request = undefined;
      try {
        pending?.abort();
      } catch {
        // An unavailable transport must not stop the remaining cleanup.
      }
    };
  },
});
