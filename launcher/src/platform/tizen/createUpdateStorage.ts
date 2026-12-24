import type { UpdateStorage } from "../../contracts/launcherInstall";
import { isVersion } from "../../shared/versions";

const UPDATES_FOLDER = "wgt-private/launcher";

interface TizenWriteFile {
  close(): void;
  writeData(data: Uint8Array): void;
}

// Added in Tizen 5.0. Older TVs only have the callback API.
export interface UpdateFilesystem {
  deleteDirectory(path: string, recursive: boolean, done: () => void, failed: (error: unknown) => void): void;
  listDirectory(path: string, done: (names: string[]) => void, failed: () => void): void;
  openFile(path: string, mode: "w", makeParents: boolean): TizenWriteFile;
  pathExists(path: string): boolean;
  toURI(path: string): string;
}

const removeFolder = (filesystem: UpdateFilesystem, folder: string) =>
  new Promise<void>((resolve, reject) => {
    if (!filesystem.pathExists(folder)) {
      resolve();
      return;
    }
    filesystem.deleteDirectory(folder, true, resolve, reject);
  });

const writeFile = (filesystem: UpdateFilesystem, path: string, data: Uint8Array) => {
  const file = filesystem.openFile(path, "w", true);
  try {
    file.writeData(data);
  } finally {
    file.close();
  }
};

export const createUpdateStorage = (filesystem: UpdateFilesystem): UpdateStorage => ({
  removeOthers(version) {
    if (!filesystem.pathExists(UPDATES_FOLDER)) {
      return;
    }
    filesystem.listDirectory(
      UPDATES_FOLDER,
      (names) => {
        names
          // Tizen 6.5 sometimes lists broken names. An empty one would delete every stored launcher.
          .filter((name) => isVersion(name) && name !== version)
          .forEach((name) => {
            // A folder that can't be deleted now is tried again at the next start.
            removeFolder(filesystem, UPDATES_FOLDER + "/" + name).catch(() => {});
          });
      },
      () => {},
    );
  },
  async save(version, files) {
    const folder = UPDATES_FOLDER + "/" + version;
    // An interrupted update can leave files behind.
    await removeFolder(filesystem, folder);
    try {
      files.forEach(({ data, name }) => writeFile(filesystem, folder + "/" + name, data));
    } catch (error) {
      // Free the space again when the storage is full.
      await removeFolder(filesystem, folder);
      throw error;
    }
    return { folder, uri: filesystem.toURI(folder) };
  },
});
