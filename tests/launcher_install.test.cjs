const assert = require("node:assert/strict");
const { createHash, generateKeyPairSync, sign } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { deflateRawSync } = require("node:zlib");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");

const { createLauncherInstaller } = loadTypeScript("launcher/src/services/launcherInstall/createLauncherInstaller.ts");
const { createSignatureCheck } = loadTypeScript("launcher/src/platform/tizen/createSignatureCheck.ts");
const { createUpdateStorage } = loadTypeScript("launcher/src/platform/tizen/createUpdateStorage.ts");

const RELEASE = "https://github.com/helalaou/AeroTizen/releases/download/launcher-v3.9.0/";
const MANIFEST = RELEASE + "launcher-release.json";
const SIGNATURE = MANIFEST + ".sig";
const PACKAGE = RELEASE + "aerotizen-launcher-3.9.0.wgt";
const RELEASE_KEY = generateKeyPairSync("ec", { namedCurve: "P-256" });
const OTHER_KEY = generateKeyPairSync("ec", { namedCurve: "P-256" });
const INSTALLED_PAGE = "file:///opt/usr/apps/DclHome001/res/wgt/index.html";
const DATA = "file:///opt/usr/home/owner/apps_rw/DclHome001/data";
const INSTALLED_AT = Date.UTC(2026, 11, 23);
const CRC32_POLYNOMIAL = 0xedb88320;

const crc32 = (data) => {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? CRC32_POLYNOMIAL : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

// Same layout as tools/build_release.py: every file deflated, no archive comment.
const zip = (files, damage = {}) => {
  const locals = [];
  const directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const packed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(Buffer.byteLength(name), 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(damage.method ?? 8, 10);
    entry.writeUInt32LE(damage.crc32 ?? crc32(data), 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(Buffer.byteLength(name), 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), packed);
    directory.push(entry, Buffer.from(name));
    offset += local.length + Buffer.byteLength(name) + packed.length;
  }
  const entries = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(entries.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, entries, end]);
};

const toArrayBuffer = (buffer) => new Uint8Array(buffer).buffer;

// Same format as tools/sign-launcher-release.mjs.
const signManifest = (manifest, { privateKey } = RELEASE_KEY) =>
  sign("sha256", manifest, { key: privateKey, dsaEncoding: "ieee-p1363" });

const createTv = () => {
  const files = new Map();
  const inFolder = (folder) => [...files.keys()].filter((path) => path.startsWith(folder.replace(/\/$/, "") + "/"));
  const filesystem = {
    pathExists: (path) => inFolder(path).length > 0,
    toURI: (path) => path.replace("wgt-private", DATA),
    openFile: (path, mode, makeParents) => {
      assert.equal(mode, "w");
      assert.equal(makeParents, true);
      return { writeData: (data) => files.set(path, Buffer.from(data).toString()), close() {} };
    },
    deleteDirectory(folder, recursive, done) {
      assert.equal(recursive, true);
      inFolder(folder).forEach((path) => files.delete(path));
      done();
    },
    listDirectory(folder, done) {
      done([...new Set(inFolder(folder).map((path) => path.slice(folder.length + 1).split("/")[0]))]);
    },
  };
  return { files, filesystem };
};

const createInstaller = ({
  package: wgt = zip({ "index.html": "<title>3.9.0</title>", "js/launcher-ui.js": "start()" }),
  installedAt = INSTALLED_AT,
  manifest = {},
  page = INSTALLED_PAGE,
  runningVersion = "3.8.0",
  signature = signManifest,
  stored = null,
  readStored = () => stored,
  tv = createTv(),
} = {}) => {
  const log = { downloads: [], opened: [], saved: stored };
  const manifestData = Buffer.from(
    JSON.stringify({
      schema_version: 1,
      version: "3.9.0",
      min_installed_version: "3.8.0",
      sha256: createHash("sha256").update(wgt).digest("hex"),
      ...manifest,
    }),
  );
  const assets = { [MANIFEST]: manifestData, [SIGNATURE]: signature(manifestData), [PACKAGE]: wgt };
  const installer = createLauncherInstaller(
    {
      decompress: (gzip) => new Response(gzip.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
      digest: (data) => crypto.subtle.digest("SHA-256", data),
      download: async (url) => {
        log.downloads.push(url);
        if (!assets[url]) throw new Error("404");
        return toArrayBuffer(assets[url]);
      },
      files: createUpdateStorage(tv.filesystem),
      installedAt: () => installedAt,
      isInstalledPage: () => page === INSTALLED_PAGE,
      openPage: (address) => log.opened.push(address),
      page,
      readStored,
      saveStored: (launcher) => {
        log.saved = launcher;
      },
      verify: createSignatureCheck(crypto.subtle, RELEASE_KEY.publicKey.export({ format: "pem", type: "spki" })),
    },
    runningVersion,
  );
  return { files: tv.files, installer, log };
};

const KNOWN_PERMISSIONS = [
  "DclHome001.Watcher",
  "http://tizen.org/privilege/internet",
  "http://tizen.org/privilege/filesystem.read",
  "http://tizen.org/privilege/filesystem.write",
  "http://tizen.org/privilege/application.launch",
  "http://tizen.org/privilege/application.info",
  "http://tizen.org/privilege/tv.window",
  "http://tizen.org/privilege/tv.inputdevice",
  "http://developer.samsung.com/privilege/productinfo",
  "http://tizen.org/privilege/bluetooth",
  "http://tizen.org/privilege/bluetooth.admin",
];

const STORED = {
  version: "3.8.5",
  page: DATA + "/launcher/3.8.5/index.html",
  pageFile: "wgt-private/launcher/3.8.5/index.html",
  installedAt: INSTALLED_AT,
  installedVersion: "3.8.0",
  installedPage: INSTALLED_PAGE,
  failed: false,
  unconfirmedStarts: 0,
};

test("an update is unpacked into its own folder and opened through the installed page", async () => {
  const { files, installer, log } = createInstaller();
  assert.equal(await installer.install("3.9.0"), "restarting");
  assert.deepEqual(Object.fromEntries(files), {
    "wgt-private/launcher/3.9.0/index.html": "<title>3.9.0</title>",
    "wgt-private/launcher/3.9.0/js/launcher-ui.js": "start()",
  });
  assert.deepEqual(log.saved, {
    ...STORED,
    version: "3.9.0",
    page: DATA + "/launcher/3.9.0/index.html",
    pageFile: "wgt-private/launcher/3.9.0/index.html",
    updatedFrom: "3.8.0",
  });
  assert.deepEqual(log.opened, [INSTALLED_PAGE]);
});

test("a stored launcher checks the version installed from a computer, not its own", async () => {
  const manifest = { min_installed_version: "3.8.5" };
  const running = { page: STORED.page, runningVersion: "3.8.5", stored: STORED };
  const refused = createInstaller({ ...running, manifest });
  assert.equal(await refused.installer.install("3.9.0"), "needsComputer");
  assert.deepEqual(refused.log.downloads, [MANIFEST, SIGNATURE]);
  assert.equal(refused.log.saved, STORED);

  const accepted = createInstaller(running);
  assert.equal(await accepted.installer.install("3.9.0"), "restarting");
  assert.equal(accepted.log.saved.installedVersion, "3.8.0");
  assert.deepEqual(accepted.log.opened, [INSTALLED_PAGE]);
});

// An update from the TV keeps the permissions of the version installed from a computer.
test("new permissions are only released with a newer minimum installed version", () => {
  const config = readFileSync(path.join(__dirname, "../launcher/config.xml"), "utf8");
  const permissions = Array.from(
    config.matchAll(/<tizen:(?:privilege|service)\b[^>]*?(?:name|id)="([^"]+)"/g),
    ([, name]) => name,
  );
  assert.deepEqual(
    permissions,
    KNOWN_PERMISSIONS,
    "launcher/config.xml changed. Raise min_installed_version in launcher/release.json one patch above the latest release, then update KNOWN_PERMISSIONS.",
  );
});

test("a release without a minimum installed version needs a computer", async () => {
  const { installer } = createInstaller({ manifest: { min_installed_version: undefined } });
  assert.equal(await installer.install("3.9.0"), "needsComputer");
});

for (const [name, options] of Object.entries({
  "another version's manifest": { manifest: { version: "3.9.1" } },
  "a wrong checksum": { manifest: { sha256: "0".repeat(64) } },
  "a truncated package": { package: zip({ "index.html": "page" }).subarray(0, -4) },
  "a damaged file": { package: zip({ "index.html": "page" }, { crc32: 1 }) },
  "an unknown compression": { package: zip({ "index.html": "page" }, { method: 0 }) },
  "a path outside its folder": { package: zip({ "index.html": "page", "../index.html": "page" }) },
  "no start page": { package: zip({ "config.xml": "<widget/>" }) },
})) {
  test(`a release with ${name} is rejected before anything is stored`, async () => {
    const { files, installer, log } = createInstaller(options);
    await assert.rejects(installer.install("3.9.0"));
    assert.equal(files.size, 0);
    assert.equal(log.saved, null);
    assert.deepEqual(log.opened, []);
  });
}

for (const [name, signature] of Object.entries({
  "no signature": () => undefined,
  "a signature from another key": (manifest) => signManifest(manifest, OTHER_KEY),
  "a manifest changed after signing": (manifest) => signManifest(Buffer.concat([manifest, Buffer.from("\n")])),
})) {
  test(`a release with ${name} is rejected before its package is downloaded`, async () => {
    const { files, installer, log } = createInstaller({ signature });
    await assert.rejects(installer.install("3.9.0"));
    assert.deepEqual(log.downloads, [MANIFEST, SIGNATURE]);
    assert.equal(files.size, 0);
    assert.equal(log.saved, null);
  });
}

test("a stored launcher uses the record when it becomes readable after startup", async () => {
  let record = null;
  const { installer, log } = createInstaller({
    page: STORED.page,
    runningVersion: STORED.version,
    readStored: () => record,
  });
  record = STORED;

  assert.equal(await installer.install("3.9.0"), "restarting");
  assert.equal(log.saved.installedVersion, STORED.installedVersion);
  assert.deepEqual(log.opened, [INSTALLED_PAGE]);
});

test("a stored launcher with an unreadable record cannot start an update", async () => {
  const { installer, log } = createInstaller({ page: STORED.page, runningVersion: STORED.version });

  await assert.rejects(installer.install("3.9.0"), /identify the installed launcher/);
  assert.deepEqual(log.downloads, []);
  assert.equal(log.saved, null);
});

test("a start that can't read the record keeps the stored launcher", () => {
  const tv = createTv();
  tv.files.set(STORED.pageFile, "kept");
  createInstaller({ stored: null, tv });
  assert.deepEqual([...tv.files.keys()], [STORED.pageFile]);
});

test("leftovers from an interrupted update are replaced", async () => {
  const tv = createTv();
  tv.files.set("wgt-private/launcher/3.9.0/js/old.js", "old");
  const { files, installer } = createInstaller({ tv, stored: { ...STORED, version: "3.9.0" } });
  await installer.install("3.9.0");
  assert.equal(files.has("wgt-private/launcher/3.9.0/js/old.js"), false);
});

test("a full storage keeps no part of the update", async () => {
  const tv = createTv();
  const openFile = tv.filesystem.openFile;
  tv.filesystem.openFile = (path, ...rest) => {
    if (path.endsWith(".js")) throw new Error("No space left");
    return openFile(path, ...rest);
  };
  const { files, installer, log } = createInstaller({ tv });
  await assert.rejects(installer.install("3.9.0"), /No space left/);
  assert.equal(files.size, 0);
  assert.equal(log.saved, null);
});

test("nothing is downloaded when the TV gives no install time to compare with later", async () => {
  const { installer, log } = createInstaller({ installedAt: NaN });
  await assert.rejects(installer.install("3.9.0"), /when the launcher was installed/);
  assert.deepEqual([log.downloads, log.saved], [[], null]);
});

test("startup ignores the broken folder names Tizen 6.5 can list", () => {
  const tv = createTv();
  tv.files.set("wgt-private/launcher/3.8.5/index.html", "stored");
  tv.filesystem.listDirectory = (folder, done) => done(["", "ncher", "3.8.5"]);
  createInstaller({ tv, stored: STORED });
  assert.deepEqual([...tv.files.values()], ["stored"]);
});

test("startup deletes older copies, and a copy that failed to start", () => {
  const start = (stored) => {
    const tv = createTv();
    tv.files.set("wgt-private/launcher/3.8.1/index.html", "older");
    tv.files.set("wgt-private/launcher/3.8.5/index.html", "stored");
    const { installer } = createInstaller({ tv, stored });
    return { kept: [...tv.files.values()], failedVersion: installer.failedVersion };
  };
  assert.deepEqual(start(STORED), { kept: ["stored"], failedVersion: null });
  assert.deepEqual(start({ ...STORED, failed: true }), { kept: [], failedVersion: "3.8.5" });
});
