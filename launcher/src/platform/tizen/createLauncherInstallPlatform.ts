import type { LauncherInstallPlatform } from "../../contracts/launcherInstall";
import type { RecordHost } from "../../shared/createRecordStorage";
import { createRecordStorage } from "../../shared/createRecordStorage";
import type { InstalledApp } from "../../shared/storedLauncher";
import { readInstallTime, readStoredLauncher, saveStoredLauncher } from "../../shared/storedLauncher";

import { createSignatureCheck } from "./createSignatureCheck";
import type { UpdateFilesystem } from "./createUpdateStorage";
import { createUpdateStorage } from "./createUpdateStorage";

const HTTP_OK = 200;
const DOWNLOAD_TIMEOUT_MS = 60000;
const INSTALLED_PAGE_PATH = "wgt-package/index.html";
// Some TVs show the installed page at the root of the app instead of its full path.
const INSTALLED_PAGE_AT_ROOT = "file:///index.html";
const REQUIRED_METHODS = ["deleteDirectory", "listDirectory", "openFile", "pathExists", "toURI"] as const;

interface InstallHost {
  readonly crypto?: { subtle?: Pick<SubtleCrypto, "digest" | "importKey" | "verify"> };
  readonly DecompressionStream?: new (format: "gzip") => ReadableWritablePair<Uint8Array, BufferSource>;
  readonly document: Pick<Document, "addEventListener" | "hidden" | "removeEventListener">;
  readonly localStorage: Storage;
  readonly location: Pick<Location, "href" | "replace">;
  readonly Response: typeof Response;
  readonly tizen?: (InstalledApp & RecordHost["tizen"] & { filesystem?: Partial<UpdateFilesystem> }) | null;
  readonly XMLHttpRequest: typeof XMLHttpRequest;
}

const canStoreFiles = (filesystem: Partial<UpdateFilesystem> | null | undefined): filesystem is UpdateFilesystem =>
  REQUIRED_METHODS.every((name) => typeof filesystem?.[name] === "function");

const download = (host: InstallHost, url: string) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const request = new host.XMLHttpRequest();
    const fail = () => reject(new Error("Could not download the update"));
    request.open("GET", url);
    request.responseType = "arraybuffer";
    request.timeout = DOWNLOAD_TIMEOUT_MS;
    request.onload = () => {
      if (request.status === HTTP_OK && request.response) {
        resolve(request.response as ArrayBuffer);
      } else {
        fail();
      }
    };
    request.onerror = request.ontimeout = request.onabort = fail;
    request.send();
  });

// A page that loads in the background tells the Watcher that the launcher is back, and it could then cover the open app.
const openWhenVisible = ({ document, location }: InstallHost, page: string) => {
  const open = () => {
    if (!document.hidden) {
      document.removeEventListener("visibilitychange", open);
      location.replace(page);
    }
  };
  document.addEventListener("visibilitychange", open);
  open();
};

// Returns null on TVs that can't unpack or store an update, so Settings shows the computer command instead.
export const createLauncherInstallPlatform = (
  host: InstallHost,
  releaseKey: string,
): LauncherInstallPlatform | null => {
  const { DecompressionStream } = host;
  const filesystem = host.tizen?.filesystem;
  const subtle = host.crypto?.subtle;
  if (!DecompressionStream || !subtle || !canStoreFiles(filesystem)) {
    return null;
  }
  const page = host.location.href.split(/[?#]/)[0];
  return {
    decompress: (gzip) => new host.Response(gzip.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
    digest: (data) => subtle.digest("SHA-256", data),
    download: (url) => download(host, url),
    files: createUpdateStorage(filesystem),
    installedAt: () => readInstallTime(host.tizen),
    isInstalledPage: () =>
      page === INSTALLED_PAGE_AT_ROOT || page === new URL(filesystem.toURI(INSTALLED_PAGE_PATH)).href,
    openPage: (target) => openWhenVisible(host, target),
    page,
    readStored: () => readStoredLauncher(createRecordStorage(host)),
    saveStored: (launcher) => saveStoredLauncher(createRecordStorage(host), launcher),
    verify: createSignatureCheck(subtle, releaseKey),
  };
};
