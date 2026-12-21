export interface TizenReadStream {
  close(): void;
  read(bytes: number): string;
}

export interface TizenReadFile {
  readonly fileSize: number;
  readonly fullPath?: string;
  readonly name?: string;
  openStream(mode: "r", done: (stream: TizenReadStream) => void, failed: () => void, encoding: "UTF-8"): void;
  readAsText(done: (text: string) => void, failed: () => void, encoding: "UTF-8"): void;
}

interface TizenStorage {
  readonly label: string;
  readonly state: string;
  readonly type: string;
}

export interface ReadonlyTizenFilesystem {
  listStorages?(done: (storages: readonly TizenStorage[]) => void, failed: () => void): void;
  resolve(path: string, done: (file: TizenReadFile) => void, failed: () => void, mode: "r"): void;
}
