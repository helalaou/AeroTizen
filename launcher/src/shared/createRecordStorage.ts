import type { LauncherStorage } from "./storedLauncher";

const RECORD_FILE = "wgt-private/launcher/record.json";

interface RecordFile {
  close(): void;
  readString(): string;
  writeString(text: string): void;
}

export interface RecordHost {
  readonly localStorage: Storage;
  readonly tizen?: {
    filesystem?: { openFile?(path: string, mode: "r" | "w", makeParents: boolean): RecordFile };
  } | null;
}

const withFile = <Result>(file: RecordFile, action: (file: RecordFile) => Result) => {
  try {
    return action(file);
  } finally {
    file.close();
  }
};

// The TV sometimes starts the app with an empty localStorage, or loses its last changes when the power goes out.
// A file beside the stored launcher keeps the record then. localStorage covers a file that was cut off.
export const createRecordStorage = ({ localStorage, tizen }: RecordHost): LauncherStorage => {
  const filesystem = tizen?.filesystem;
  const write = (key: string, text: string) => {
    if (!filesystem?.openFile) {
      localStorage.setItem(key, text);
      return;
    }
    withFile(filesystem.openFile(RECORD_FILE, "w", true), (file) => file.writeString(text));
    try {
      localStorage.setItem(key, text);
    } catch {
      // The file has the record.
    }
  };
  return {
    getItem(key) {
      try {
        const text =
          filesystem?.openFile && withFile(filesystem.openFile(RECORD_FILE, "r", false), (file) => file.readString());
        if (text) {
          JSON.parse(text);
          return text;
        }
      } catch {
        // There is no complete file yet.
      }
      return localStorage.getItem(key);
    },
    removeItem: (key) => write(key, "null"),
    setItem: write,
  };
};
