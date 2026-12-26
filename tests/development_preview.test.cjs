const assert = require("node:assert/strict");
const { test } = require("node:test");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { createAppsPlatform } = loadTypeScript("launcher/src/platform/tizen/createAppsPlatform.ts");
const { createInputsPlatform } = loadTypeScript("launcher/src/platform/tizen/createInputsPlatform.ts");
const { createAppsService } = loadTypeScript("launcher/src/services/createAppsService.ts");
const { createSettingsService } = loadTypeScript("launcher/src/services/createSettingsService.ts");
const { createPreviewPlatforms } = loadTypeScript("launcher/src/dev/createPreviewPlatforms.ts");
const { describeApp: describePreviewApp } = loadTypeScript("launcher/src/dev/previewAppPresentation.ts");
const { readPreviewSettings, withPreviewSettings } = loadTypeScript("launcher/src/dev/previewSettings.ts");

const SOURCES = [
  { id: "demo6", name: "Disney+" },
  { id: "demo1", name: "Netflix" },
  { id: "demo3", name: "Prime Video" },
];

test("demo presets parse supported options and resolve source names to demo IDs", () => {
  const query =
    "?theme=halo&layout=cinema&coverArt=1&continueWatching=true&continueWatchingHeading=0" +
    "&continueWatchingApps=prime-video,disney-plus,prime-video,unknown";
  assert.deepEqual(readPreviewSettings(query, SOURCES), {
    theme: "halo",
    homeLayout: "cinema",
    continueWatching: true,
    continueWatchingApps: ["demo6", "demo3"],
    continueWatchingCoverArt: true,
    showContinueWatchingHeading: false,
  });
  assert.deepEqual(readPreviewSettings("?continueWatching=false&continueWatchingApps=", SOURCES), {
    continueWatching: false,
    continueWatchingApps: [],
  });
  assert.deepEqual(readPreviewSettings("?continueWatchingApps=all", SOURCES), {
    continueWatchingApps: ["demo6", "demo1", "demo3"],
  });
});

test("invalid demo options leave saved settings in effect", () => {
  const query = "?theme=unknown&layout=other&coverArt=on&continueWatchingApps=unknown&showWeather=0";
  assert.deepEqual(readPreviewSettings(query, SOURCES), {});
  const options = Object.freeze({});
  assert.equal(withPreviewSettings(options, readPreviewSettings(query, SOURCES)), options);
});

test("demo preset edits use visit storage and preserve the saved settings", () => {
  const original = JSON.stringify({ theme: "frost", homeLayout: "standard", showWeather: false });
  let saved = original;
  const options = {
    storageKey: "settings",
    storage: {
      getItem: () => saved,
      setItem: (_key, value) => {
        saved = value;
      },
    },
    locale: { timeFormat: () => "24", tempUnit: () => "C" },
    speedRange: { MIN: 0, MAX: 2 },
  };
  const preset = readPreviewSettings("?theme=halo&layout=cinema", SOURCES);
  const visit = createSettingsService(withPreviewSettings(options, preset));
  visit.load();
  assert.equal(visit.getSnapshot().theme, "halo");
  assert.equal(visit.getSnapshot().homeLayout, "cinema");
  assert.equal(visit.getSnapshot().showWeather, false);
  visit.update({ theme: "retro", showWeather: true });
  visit.load();
  assert.equal(visit.getSnapshot().theme, "retro");
  assert.equal(visit.getSnapshot().showWeather, true);
  assert.equal(saved, original);
  const normal = createSettingsService(options);
  normal.load();
  assert.equal(normal.getSnapshot().theme, "frost");
  assert.equal(normal.getSnapshot().showWeather, false);
});

test("missing native APIs do not manufacture app or input inventory", () => {
  const host = { AeroTizen: { tizen: null, config: {} }, document: { hidden: false } };
  let apps;
  let sources;
  createAppsPlatform(host).readInstalled((value) => {
    apps = value;
  });
  createInputsPlatform(host).read((value) => {
    sources = value;
  });
  assert.equal(apps, null);
  assert.equal(sources, null);
});

test("missing app APIs retain the real label cache and settle discovery as unavailable", () => {
  const cached = [{ id: "real.app", name: "Installed app", icon: "native.png" }];
  const config = { STORE_PACKAGE: /./, HIDDEN_APPS: /^$/, HBBTV_APP_ID: "tv", DEFAULT_HOME_APPS: [] };
  const platform = createAppsPlatform({ AeroTizen: { tizen: null, config } });
  const service = createAppsService({
    catalog: { preloadedStoreId: () => null },
    config,
    platform,
    storage: {
      getItem: () => JSON.stringify(cached),
      setItem() {
        assert.fail("unavailable discovery wrote cache");
      },
    },
  });
  service.restore();
  let result;
  service.load((success) => {
    result = success;
  });
  assert.equal(result, false);
  assert.equal(service.getSnapshot().ready, false);
  assert.deepEqual(service.getSnapshot().all, cached);
  service.dispose();
});

test("explicit preview adapters provide sample data and preserve supplied native adapters", () => {
  let enabled = true;
  const icon = "data:image/png;base64,iVBORw0KGgo=";
  const adapters = createPreviewPlatforms(() => enabled, { appIcons: { demo0: icon } });
  const host = { AeroTizen: { tizen: null, config: {} }, document: { hidden: false } };
  const apps = createAppsPlatform(host);
  const inputs = createInputsPlatform(host);
  let records;
  let sources;
  adapters.apps(apps).readInstalled((value) => {
    records = value;
  });
  adapters.inputs(inputs).read((value) => {
    sources = value;
  });
  assert.equal(records.length, 25);
  const youtube = records.find((app) => app.id === "demo0");
  assert.equal(youtube.name, "YouTube");
  assert.equal(youtube.iconPath, icon);
  assert.equal(records.find((app) => app.id === "demo1").iconPath, "");
  assert.equal(sources.length, 4);
  assert.ok(Object.isFrozen(records) && Object.isFrozen(sources));
  const deviceInfo = { read: () => () => undefined };
  let device;
  adapters.deviceInfo(deviceInfo).read((value) => {
    device = value;
  });
  assert.equal(device.model, "UN65DU7200FXZA");
  enabled = false;
  assert.equal(adapters.apps(apps), apps);
  assert.equal(adapters.inputs(inputs), inputs);
  assert.equal(adapters.deviceInfo(deviceInfo), deviceInfo);
});

test("browser preview renders supplied PNGs as tile artwork and leaves native paths to the TV", () => {
  const icon = "data:image/png;base64,iVBORw0KGgo=";
  const app = { id: "demo0", name: "YouTube" };
  assert.deepEqual(describePreviewApp({ ...app, icon }, { tv: false }), {
    title: "YouTube",
    artwork: [icon],
    appIcon: "",
  });
  const nativeIcon = "/opt/usr/home/owner/apps_rw/test/icon.png";
  assert.deepEqual(describePreviewApp({ ...app, icon: nativeIcon }, { tv: false }).artwork, []);
  assert.ok(describePreviewApp({ ...app, icon: nativeIcon }, { tv: true }).artwork.includes(nativeIcon));
});

test("the preview Bluetooth adapter supplies sample devices and is replaced only while enabled", async () => {
  let enabled = true;
  const adapters = createPreviewPlatforms(() => enabled);
  const native = { state: () => "unavailable" };
  const bluetooth = adapters.bluetooth(native);
  assert.equal(bluetooth.state(), "on");
  const paired = await bluetooth.listPaired();
  assert.deepEqual(
    paired.devices.map((device) => [device.name, device.kind, device.connected]),
    [
      ["Xbox Wireless Controller", "controller", true],
      ["DualSense Wireless Controller", "controller", false],
      ["Echo Dot-4HK", "audio", false],
    ],
  );
  const updates = [];
  bluetooth.startScan((update) => updates.push(update));
  bluetooth.stopScan();
  assert.deepEqual(
    updates.map((update) => update.scanning),
    [true, false],
  );
  enabled = false;
  assert.equal(adapters.bluetooth(native), native);
});
