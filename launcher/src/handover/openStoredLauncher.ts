import type { RecordHost } from "../shared/createRecordStorage";
import { createRecordStorage } from "../shared/createRecordStorage";
import type { InstalledApp, StoredLauncher } from "../shared/storedLauncher";
import {
  forgetStoredLauncher,
  readInstallTime,
  readStoredLauncher,
  saveStoredLauncher,
} from "../shared/storedLauncher";

// Turning the TV off during startup also leaves a start unconfirmed, so one is not enough to give up.
const MAX_UNCONFIRMED_STARTS = 2;

export interface HandoverHost {
  addEventListener(type: "load", listener: () => void): void;
  readonly localStorage: Storage;
  readonly location: Pick<Location, "href" | "replace">;
  stop(): void;
  readonly tizen?:
    | (InstalledApp & {
        filesystem?: NonNullable<RecordHost["tizen"]>["filesystem"] & {
          deleteDirectory?(path: string, recursive: boolean): void;
          pathExists?(path: string): boolean;
        };
      })
    | null;
}

export interface LauncherHandover {
  // Called while the page loads, once Home is drawn. Without it, the stored launcher counts as not started.
  confirmStart(): void;
}

const NOTHING_TO_CONFIRM: LauncherHandover = { confirmStart: () => {} };

const saveIfPossible = (host: HandoverHost, launcher: StoredLauncher) => {
  try {
    saveStoredLauncher(createRecordStorage(host), launcher);
  } catch {
    // Neither a working Home nor the way back to the installed page may depend on free storage.
  }
};

const watchStoredStart = (host: HandoverHost, stored: StoredLauncher): LauncherHandover => {
  let confirmed = false;
  // The launcher script draws Home before the page has loaded, unless it fails.
  host.addEventListener("load", () => {
    if (!confirmed) {
      saveIfPossible(host, { ...stored, failed: true });
      host.location.replace(stored.installedPage);
    }
  });
  return {
    confirmStart: () => {
      confirmed = true;
      saveIfPossible(host, { ...stored, unconfirmedStarts: 0 });
    },
  };
};

const openFromInstalledPage = (host: HandoverHost, stored: StoredLauncher) => {
  const installedAt = readInstallTime(host.tizen);
  if (!Number.isNaN(installedAt) && installedAt !== stored.installedAt) {
    forgetStoredLauncher(createRecordStorage(host));
    // Nothing opens the stored copy anymore, so free its space.
    host.tizen?.filesystem?.deleteDirectory?.(stored.pageFile.slice(0, stored.pageFile.lastIndexOf("/")), true);
    return;
  }
  if (stored.failed) {
    return;
  }
  // The TV may not answer yet while it starts up. Keep the update and try again at the next start.
  if (Number.isNaN(installedAt) || !host.tizen?.filesystem?.pathExists?.(stored.pageFile)) {
    return;
  }
  if (stored.unconfirmedStarts >= MAX_UNCONFIRMED_STARTS) {
    saveStoredLauncher(createRecordStorage(host), { ...stored, failed: true });
    return;
  }
  // If this can't be saved, the installed launcher opens: a stored copy that fails would come back every time.
  saveStoredLauncher(createRecordStorage(host), { ...stored, unconfirmedStarts: stored.unconfirmedStarts + 1 });
  // Keep the installed launcher from starting while the page changes.
  host.stop();
  host.location.replace(stored.page);
};

// Runs first in both the installed and the stored page.
export const openStoredLauncher = (host: HandoverHost): LauncherHandover => {
  try {
    const stored = readStoredLauncher(createRecordStorage(host));
    if (stored && host.location.href.split(/[?#]/)[0] === stored.page) {
      return watchStoredStart(host, stored);
    }
    if (stored) {
      openFromInstalledPage(host, stored);
    }
  } catch {
    // The installed launcher must open even if its storage or files can't be read.
  }
  return NOTHING_TO_CONFIRM;
};
