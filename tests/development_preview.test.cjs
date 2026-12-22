const assert = require("node:assert/strict");
const { test } = require("node:test");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { createAppsPlatform } = loadTypeScript("launcher/src/platform/tizen/createAppsPlatform.ts");
const { createInputsPlatform } = loadTypeScript("launcher/src/platform/tizen/createInputsPlatform.ts");
const { createAppsService } = loadTypeScript("launcher/src/services/createAppsService.ts");
const { createPreviewPlatforms } = loadTypeScript("launcher/src/dev/createPreviewPlatforms.ts");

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
  const adapters = createPreviewPlatforms(() => enabled);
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
  assert.equal(records.find((app) => app.id === "demo0").name, "YouTube");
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
