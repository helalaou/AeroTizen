interface TizenSystem {
  readonly systeminfo?: { getCapability(name: string): unknown };
}

// Major and minor version, such as "5.5", or null when the TV doesn't report it.
export const readTizenVersion = (tizen: TizenSystem | null | undefined): string | null => {
  try {
    const version = tizen?.systeminfo?.getCapability("http://tizen.org/feature/platform.version");
    return /^\d+\.\d+/.exec(String(version))?.[0] ?? null;
  } catch {
    return null;
  }
};
