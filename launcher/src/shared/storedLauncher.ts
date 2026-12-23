import { isVersion } from "./versions";

const STORAGE_KEY = "aerotizen.storedLauncher";

// A launcher version downloaded on the TV. An app can't replace its own installed files, so the installed page
// opens this copy instead. Both versions read this record, so later releases may only add optional fields.
export interface StoredLauncher {
  // It didn't start, so the installed launcher runs instead.
  readonly failed: boolean;
  // When a computer last installed the launcher. A later install replaces the stored copy.
  readonly installedAt: number;
  readonly installedPage: string;
  // The version installed from a computer, which owns the app's permissions and the Watcher.
  readonly installedVersion: string;
  readonly page: string;
  // The same page as a path in the app's private storage.
  readonly pageFile: string;
  // Starts since the copy last showed Home.
  readonly unconfirmedStarts: number;
  readonly version: string;
}

export interface InstalledApp {
  readonly application?: { getAppInfo?(): { installDate?: Date } };
}

type LauncherStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

const isStoredLauncher = (value: Partial<Record<keyof StoredLauncher, unknown>> | null): value is StoredLauncher =>
  value !== null &&
  typeof value === "object" &&
  isVersion(value.version) &&
  isVersion(value.installedVersion) &&
  typeof value.failed === "boolean" &&
  typeof value.installedAt === "number" &&
  typeof value.installedPage === "string" &&
  typeof value.page === "string" &&
  typeof value.pageFile === "string" &&
  typeof value.unconfirmedStarts === "number";

// NaN when the TV doesn't say, which never matches a stored launcher.
export const readInstallTime = (tizen: InstalledApp | null | undefined) =>
  Number(tizen?.application?.getAppInfo?.().installDate);

export const readStoredLauncher = (storage: LauncherStorage): StoredLauncher | null => {
  try {
    const value = JSON.parse(storage.getItem(STORAGE_KEY) || "null") as Partial<StoredLauncher> | null;
    return isStoredLauncher(value) ? value : null;
  } catch {
    return null;
  }
};

export const saveStoredLauncher = (storage: LauncherStorage, launcher: StoredLauncher) =>
  storage.setItem(STORAGE_KEY, JSON.stringify(launcher));

export const forgetStoredLauncher = (storage: LauncherStorage) => storage.removeItem(STORAGE_KEY);
