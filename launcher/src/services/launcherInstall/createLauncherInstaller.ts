import type { LauncherInstallPlatform } from "../../contracts/launcherInstall";
import type { LauncherInstaller } from "../../contracts/updates";
import { isNewerVersion, isVersion } from "../../shared/versions";

import { readPackage } from "./readPackage";

const RELEASES = "https://github.com/helalaou/aerotizen/releases/download/launcher-v";
const MANIFEST = "launcher-release.json";
const SIGNATURE = MANIFEST + ".sig";
const MANIFEST_SCHEMA = 1;
const START_PAGE = "index.html";
const SHA256 = /^[0-9a-f]{64}$/;

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

const readManifest = (data: ArrayBuffer, version: string) => {
  const manifest = JSON.parse(new TextDecoder().decode(data)) as Record<string, unknown>;
  const { min_installed_version: minInstalledVersion, sha256 } = manifest;
  if (
    manifest.schema_version !== MANIFEST_SCHEMA ||
    manifest.version !== version ||
    typeof sha256 !== "string" ||
    !SHA256.test(sha256)
  ) {
    throw new Error("The release manifest is invalid");
  }
  return { minInstalledVersion, sha256 };
};

export const createLauncherInstaller = (
  platform: LauncherInstallPlatform,
  runningVersion: string,
): LauncherInstaller => {
  const storedAtStartup = platform.readStored();
  // Without a record, a stored copy may still be in use: the TV can fail to read the record.
  if (storedAtStartup) {
    platform.files.removeOthers(storedAtStartup.failed ? null : storedAtStartup.version);
  }

  return {
    failedVersion: storedAtStartup?.failed ? storedAtStartup.version : null,
    async install(version) {
      const stored = platform.readStored();
      const runsStored = stored !== null && platform.page === stored.page;
      if (!runsStored && !platform.isInstalledPage()) {
        throw new Error("Could not identify the installed launcher");
      }
      // The installed page opens the stored copy, and still owns the permissions and the Watcher.
      const installedVersion = runsStored ? stored.installedVersion : runningVersion;
      const installedPage = runsStored ? stored.installedPage : platform.page;
      const installedAt = platform.installedAt();
      if (Number.isNaN(installedAt)) {
        throw new Error("The TV does not say when the launcher was installed");
      }
      const release = RELEASES + version + "/";
      const [manifestData, signature] = await Promise.all([
        platform.download(release + MANIFEST),
        platform.download(release + SIGNATURE),
      ]);
      // Nothing in the manifest can be trusted before this, including the checksum.
      if (!(await platform.verify(manifestData, signature))) {
        throw new Error("The release manifest has the wrong signature");
      }
      const manifest = readManifest(manifestData, version);
      // A release without this field was not made for updating from the TV.
      if (!isVersion(manifest.minInstalledVersion) || isNewerVersion(manifest.minInstalledVersion, installedVersion)) {
        return "needsComputer";
      }
      const data = await platform.download(release + "aerotizen-launcher-" + version + ".wgt");
      if (toHex(await platform.digest(data)) !== manifest.sha256) {
        throw new Error("The download does not match its checksum");
      }
      const files = await readPackage(data, platform.decompress);
      if (!files.some(({ name }) => name === START_PAGE)) {
        throw new Error("The package has no start page");
      }
      const { folder, uri } = await platform.files.save(version, files);
      platform.saveStored({
        version,
        page: uri + "/" + START_PAGE,
        pageFile: folder + "/" + START_PAGE,
        installedAt,
        installedVersion,
        installedPage,
        failed: false,
        unconfirmedStarts: 0,
        updatedFrom: runningVersion,
      });
      platform.openPage(installedPage);
      return "restarting";
    },
  };
};
