import type { Store } from "../shared/state/createStore";

export type LauncherUpdateCheck = "idle" | "checking" | "current" | "failed";

// "reverted" means the update was installed but didn't start, so the TV went back to the installed launcher.
export type LauncherInstallStatus = "unsupported" | "ready" | "installing" | "needsComputer" | "failed" | "reverted";

export interface LauncherInstaller {
  // The last version that didn't start on this TV.
  readonly failedVersion: string | null;
  install(version: string): Promise<"needsComputer" | "restarting">;
}

export interface LauncherUpdateSnapshot {
  // Result of the last check started from Settings. Background checks stay silent.
  readonly check: LauncherUpdateCheck;
  readonly install: LauncherInstallStatus;
  readonly installedVersion: string;
  readonly latestVersion: string | null;
  readonly releaseNotes: readonly string[];
  readonly unread: boolean;
}

export interface LauncherUpdateNotice extends Store<LauncherUpdateSnapshot> {
  acknowledge(): void;
  checkNow(): void;
  install(): void;
  // Tells people with an older TV why it can't install updates itself.
  readonly tizenVersion: string | null;
}
