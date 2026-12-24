import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { StoredLauncher } from "../shared/storedLauncher";
import { readFinishedUpdate, readStoredLauncher, saveStoredLauncher } from "../shared/storedLauncher";

import type { HandoverHost } from "./openStoredLauncher";
import { openStoredLauncher } from "./openStoredLauncher";

const INSTALLED_PAGE = "file:///opt/usr/apps/DclHome001/res/wgt/index.html";
const STORED_PAGE = "file:///opt/usr/home/owner/apps_rw/DclHome001/data/launcher/3.9.0/index.html";
const INSTALLED_AT = Date.UTC(2026, 11, 23);
const STORED: StoredLauncher = {
  version: "3.9.0",
  page: STORED_PAGE,
  pageFile: "wgt-private/launcher/3.9.0/index.html",
  installedAt: INSTALLED_AT,
  installedVersion: "3.8.0",
  installedPage: INSTALLED_PAGE,
  failed: false,
  unconfirmedStarts: 0,
};

const createHost = (page: string, { files = [STORED.pageFile], installedAt = INSTALLED_AT } = {}) => {
  const replace = vi.fn();
  const stop = vi.fn();
  const addEventListener = vi.fn<HandoverHost["addEventListener"]>();
  const host: HandoverHost = {
    localStorage,
    location: { href: page, replace },
    tizen: {
      application: { getAppInfo: () => ({ installDate: new Date(installedAt) }) },
      filesystem: { pathExists: (path) => files.includes(path) },
    },
    addEventListener,
    stop,
  };
  const finishLoading = () => addEventListener.mock.calls.forEach(([, listener]) => listener());
  return { finishLoading, host, replace, stop };
};

const startInstalled = (options?: Parameters<typeof createHost>[1]) => {
  const { host, replace, stop } = createHost(INSTALLED_PAGE + "?launch=1", options);
  openStoredLauncher(host);
  return { replace, stop };
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("the installed page stops loading and opens the stored launcher", () => {
  saveStoredLauncher(localStorage, STORED);
  const { replace, stop } = startInstalled();
  expect(replace).toHaveBeenCalledExactlyOnceWith(STORED_PAGE);
  expect(stop.mock.invocationCallOrder[0]).toBeLessThan(replace.mock.invocationCallOrder[0]);
  expect(readStoredLauncher(localStorage)).toEqual({ ...STORED, unconfirmedStarts: 1 });
});

test("a later install from a computer ends the use of the stored launcher and deletes it", () => {
  saveStoredLauncher(localStorage, STORED);
  const { host, replace } = createHost(INSTALLED_PAGE, { installedAt: INSTALLED_AT + 1000 });
  const deleteDirectory = vi.fn();
  openStoredLauncher({ ...host, tizen: { ...host.tizen, filesystem: { deleteDirectory } } });
  expect(replace).not.toHaveBeenCalled();
  expect(readStoredLauncher(localStorage)).toBeNull();
  expect(deleteDirectory).toHaveBeenCalledExactlyOnceWith("wgt-private/launcher/3.9.0", true);
});

test.each([
  ["its files", { files: [] }],
  ["the install time", { installedAt: NaN }],
])("the stored launcher is tried again at the next start when the TV can't read %s", (_, options) => {
  saveStoredLauncher(localStorage, STORED);
  expect(startInstalled(options).replace).not.toHaveBeenCalled();
  expect(startInstalled().replace).toHaveBeenCalledExactlyOnceWith(STORED_PAGE);
});

test("the installed launcher returns after two starts that never showed Home", () => {
  saveStoredLauncher(localStorage, STORED);
  expect(startInstalled().replace).toHaveBeenCalled();
  expect(startInstalled().replace).toHaveBeenCalled();
  expect(startInstalled().replace).not.toHaveBeenCalled();
  expect(startInstalled().replace).not.toHaveBeenCalled();
  expect(readStoredLauncher(localStorage)?.failed).toBe(true);
});

test("a stored launcher that loads without showing Home hands back to the installed page", () => {
  saveStoredLauncher(localStorage, { ...STORED, unconfirmedStarts: 1 });
  const { finishLoading, host, replace } = createHost(STORED_PAGE);
  openStoredLauncher(host);
  finishLoading();
  expect(replace).toHaveBeenCalledExactlyOnceWith(INSTALLED_PAGE);
  expect(startInstalled().replace).not.toHaveBeenCalled();
});

test("a stored launcher that shows Home stays open and clears its unconfirmed starts", () => {
  saveStoredLauncher(localStorage, { ...STORED, unconfirmedStarts: 1 });
  const { finishLoading, host, replace } = createHost(STORED_PAGE);
  openStoredLauncher(host).confirmStart();
  finishLoading();
  expect(replace).not.toHaveBeenCalled();
  expect(readStoredLauncher(localStorage)).toEqual(STORED);
});

test("without free storage, Home stays, a failed start hands back and the installed launcher opens", () => {
  saveStoredLauncher(localStorage, STORED);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("QuotaExceededError");
  });
  const working = createHost(STORED_PAGE);
  expect(() => openStoredLauncher(working.host).confirmStart()).not.toThrow();
  const broken = createHost(STORED_PAGE);
  openStoredLauncher(broken.host);
  broken.finishLoading();
  expect(broken.replace).toHaveBeenCalledExactlyOnceWith(INSTALLED_PAGE);
  expect(startInstalled().replace).not.toHaveBeenCalled();
});

test.each([null, "{bad json", JSON.stringify({ ...STORED, version: "../3.9.0" })])(
  "the installed launcher starts with the record %s",
  (record) => {
    if (record) {
      localStorage.setItem("aerotizen.storedLauncher", record);
    }
    expect(startInstalled().replace).not.toHaveBeenCalled();
  },
);

test("only the new version says that the update is complete", () => {
  saveStoredLauncher(localStorage, { ...STORED, updatedFrom: "3.8.0" });
  expect(readFinishedUpdate(localStorage, STORED_PAGE)).toEqual({ from: "3.8.0", to: "3.9.0" });
  expect(readFinishedUpdate(localStorage, INSTALLED_PAGE)).toBeNull();
});
