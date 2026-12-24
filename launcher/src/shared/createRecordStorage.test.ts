import { beforeEach, expect, test, vi } from "vitest";

import { createRecordStorage } from "./createRecordStorage";

const KEY = "aerotizen.storedLauncher";
const RECORD = JSON.stringify({ version: "3.9.0" });

const createTv = () => {
  let content: string | null = null;
  const openFile = vi.fn((_path: string, mode: "r" | "w") => {
    if (mode === "r" && content === null) {
      throw new Error("NotFoundError");
    }
    return {
      close: () => {},
      readString: () => content ?? "",
      writeString: (text: string) => {
        content = text;
      },
    };
  });
  return {
    cutOff: () => {
      content = content?.slice(0, 5) ?? null;
    },
    openFile,
    storage: createRecordStorage({ localStorage, tizen: { filesystem: { openFile } } }),
  };
};

beforeEach(() => localStorage.clear());

test("the record survives a start with an empty localStorage", () => {
  const { storage } = createTv();
  storage.setItem(KEY, RECORD);
  localStorage.clear();
  expect(storage.getItem(KEY)).toBe(RECORD);
});

test("localStorage covers a file that was cut off", () => {
  const { cutOff, storage } = createTv();
  storage.setItem(KEY, RECORD);
  cutOff();
  expect(storage.getItem(KEY)).toBe(RECORD);
});

test("a removed record stays removed when localStorage brings back an old one", () => {
  const { storage } = createTv();
  storage.setItem(KEY, RECORD);
  storage.removeItem(KEY);
  localStorage.setItem(KEY, RECORD);
  expect(storage.getItem(KEY)).toBe("null");
});

test("a record that can't be written is reported", () => {
  const { openFile, storage } = createTv();
  openFile.mockImplementation(() => {
    throw new Error("IOError");
  });
  expect(() => storage.setItem(KEY, RECORD)).toThrow("IOError");
});

test("without a file system, the record stays in localStorage", () => {
  const storage = createRecordStorage({ localStorage });
  storage.setItem(KEY, RECORD);
  expect(localStorage.getItem(KEY)).toBe(RECORD);
  expect(storage.getItem(KEY)).toBe(RECORD);
});
