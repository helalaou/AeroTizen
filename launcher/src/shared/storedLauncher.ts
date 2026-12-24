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
  // The version that installed this one, until the user confirms the update.
  readonly updatedFrom?: string;
  readonly version: string;
}

export interface FinishedUpdate {
  readonly from: string;
  readonly to: string;
}

export interface InstalledApp {
  readonly application?: { getAppInfo?(): { installDate?: Date } };
}

export type LauncherStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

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

// NaN when the TV doesn't say.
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

// Null unless this page is a stored launcher whose update the user hasn't confirmed yet.
export const readFinishedUpdate = (storage: LauncherStorage, page: string): FinishedUpdate | null => {
  const stored = readStoredLauncher(storage);
  return stored && stored.page === page && isVersion(stored.updatedFrom)
    ? { from: stored.updatedFrom, to: stored.version }
    : null;
};

export const confirmFinishedUpdate = (storage: LauncherStorage) => {
  const stored = readStoredLauncher(storage);
  if (stored) {
    saveStoredLauncher(storage, { ...stored, updatedFrom: undefined });
  }
};
