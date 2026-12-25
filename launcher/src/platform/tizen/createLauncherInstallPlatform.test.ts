import { expect, test, vi } from "vitest";

import { createLauncherInstallPlatform } from "./createLauncherInstallPlatform";

type InstallHost = Parameters<typeof createLauncherInstallPlatform>[0];

const PAGE = "file:///opt/usr/apps/DclHome001/res/wgt/index.html";
const SIGNATURE = { name: "ECDSA", hash: "SHA-256" };
const filesystem = {
  deleteDirectory: vi.fn(),
  listDirectory: vi.fn(),
  openFile: vi.fn(),
  pathExists: vi.fn(),
  toURI: vi.fn(),
};

const createHost = (changes: Partial<InstallHost> = {}) => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const replace = vi.fn();
  const host: InstallHost = {
    crypto,
    DecompressionStream,
    document: page,
    localStorage,
    location: { href: PAGE, replace },
    Response,
    tizen: { filesystem },
    XMLHttpRequest,
    ...changes,
  };
  return { host, page, replace };
};

const createKey = () => crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const toPem = async ({ publicKey }: CryptoKeyPair) => {
  const bytes = new Uint8Array(await crypto.subtle.exportKey("spki", publicKey));
  return "-----BEGIN PUBLIC KEY-----\n" + btoa(String.fromCharCode(...bytes)) + "\n-----END PUBLIC KEY-----\n";
};

test.each<[string, Partial<InstallHost>]>([
  ["unpack an update", { DecompressionStream: undefined }],
  ["check an update", { crypto: {} }],
  ["store an update", { tizen: { filesystem: { ...filesystem, toURI: undefined } } }],
])("a TV that can't %s doesn't offer updates", (_, changes) => {
  expect(createLauncherInstallPlatform(createHost(changes).host, "")).toBeNull();
});

test("only the page in the installed package can start an update without a record", () => {
  const toURI = vi.fn(() => PAGE);
  const tizen = { filesystem: { ...filesystem, toURI } };
  const installed = createHost({ tizen, location: { href: PAGE + "?dev#home", replace: vi.fn() } });
  const atRoot = createHost({ tizen, location: { href: "file:///index.html", replace: vi.fn() } });
  const stored = createHost({
    tizen,
    location: { href: "file:///data/launcher/3.9.0/index.html", replace: vi.fn() },
  });

  expect(createLauncherInstallPlatform(installed.host, "")!.isInstalledPage()).toBe(true);
  expect(createLauncherInstallPlatform(atRoot.host, "")!.isInstalledPage()).toBe(true);
  expect(createLauncherInstallPlatform(stored.host, "")!.isInstalledPage()).toBe(false);
  expect(toURI).toHaveBeenCalledWith("wgt-package/index.html");
});

test("only data signed with the release key is accepted", async () => {
  const [releaseKey, otherKey] = await Promise.all([createKey(), createKey()]);
  const platform = createLauncherInstallPlatform(createHost().host, await toPem(releaseKey))!;
  const data = new TextEncoder().encode("manifest").buffer;
  const sign = ({ privateKey }: CryptoKeyPair) => crypto.subtle.sign(SIGNATURE, privateKey, data);
  expect(await platform.verify(data, await sign(releaseKey))).toBe(true);
  expect(await platform.verify(data, await sign(otherKey))).toBe(false);
  expect(await platform.verify(new TextEncoder().encode("Manifest").buffer, await sign(releaseKey))).toBe(false);
});

test("an update that finishes while the launcher is on screen starts at once", () => {
  const { host, replace } = createHost();
  createLauncherInstallPlatform(host, "")!.openPage(PAGE);
  expect(replace).toHaveBeenCalledExactlyOnceWith(PAGE);
});

test("an update that finishes behind an open app starts when the launcher is back", () => {
  const { host, page, replace } = createHost();
  const platform = createLauncherInstallPlatform(host, "")!;
  page.hidden = true;
  platform.openPage(PAGE);
  page.dispatchEvent(new Event("visibilitychange"));
  expect(replace).not.toHaveBeenCalled();
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  page.dispatchEvent(new Event("visibilitychange"));
  expect(replace).toHaveBeenCalledExactlyOnceWith(PAGE);
});
