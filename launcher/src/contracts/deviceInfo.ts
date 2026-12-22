export type DeviceConnection = "ethernet" | "wifi" | "none";

// Sizes are in bytes.
export interface DeviceCapacity {
  readonly available: number;
  readonly total: number;
}

export interface DeviceResolution {
  readonly height: number;
  readonly width: number;
}

// Every field is optional: each TV model and firmware exposes a different subset.
export interface DeviceInfo {
  readonly build?: string;
  // YYYY-MM-DD
  readonly buildDate?: string;
  readonly connection?: DeviceConnection;
  // ISO 3166-1 alpha-2 code reported by the TV.
  readonly country?: string;
  readonly cpuArch?: string;
  readonly cpuMHz?: number;
  readonly firmware?: string;
  readonly ipAddress?: string;
  readonly ipv6Address?: string;
  // MAC address of the active connection, or the Ethernet adapter.
  readonly macAddress?: string;
  readonly manufacturer?: string;
  readonly memory?: DeviceCapacity;
  // Retail model name, such as UN65DU7200FXZA.
  readonly model?: string;
  // Internal model code, such as 24_KSUE_UB_T09.
  readonly modelCode?: string;
  readonly name?: string;
  readonly panelResolution?: DeviceResolution;
  readonly storage?: DeviceCapacity;
  readonly tizenVersion?: string;
  readonly wifiName?: string;
}

export interface DeviceInfoSource {
  // Calls `done` one or more times with progressively merged readings until
  // every part has answered or the returned cancel function runs.
  read(done: (info: DeviceInfo) => void): () => void;
}
