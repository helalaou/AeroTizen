import type { StoredLauncher } from "../shared/storedLauncher";

export interface PackageFile {
  readonly data: Uint8Array;
  readonly name: string;
}

export interface UpdateStorage {
  // Deletes every stored launcher except this version.
  removeOthers(version: string | null): void;
  save(version: string, files: readonly PackageFile[]): Promise<{ folder: string; uri: string }>;
}

// What the TV needs to install an update itself.
export interface LauncherInstallPlatform {
  decompress(gzip: Blob): Promise<ArrayBuffer>;
  digest(data: ArrayBuffer): Promise<ArrayBuffer>;
  download(url: string): Promise<ArrayBuffer>;
  readonly files: UpdateStorage;
  installedAt(): number;
  isInstalledPage(): boolean;
  // Waits until the launcher is on screen.
  openPage(page: string): void;
  readonly page: string;
  readStored(): StoredLauncher | null;
  saveStored(launcher: StoredLauncher): void;
  // Whether the signature was made with AeroTizen's release key.
  verify(data: ArrayBuffer, signature: ArrayBuffer): Promise<boolean>;
}
