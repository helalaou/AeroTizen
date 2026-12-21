const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const {
  classifyBluetoothDevice,
  isUnnamedBluetoothDevice,
  normalizeBluetoothAddress,
  sortFoundDevices,
  sortPairedDevices,
} = loadTypeScript("launcher/src/shared/bluetooth/bluetoothDevices.ts");
const { createBluetoothPlatform, readBluetoothDevice } = loadTypeScript(
  "launcher/src/platform/tizen/createBluetoothPlatform.ts",
);

const XBOX = "02:00:00:00:B7:01";
const GAMESIR = "02:00:00:00:B7:10";
const UNNAMED = "02:00:00:00:B7:21";

// Timers run only when a test advances the clock.
const createClock = () => {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimeout(callback, delay) {
      const id = nextId++;
      timers.set(id, { at: now + delay, callback });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) {
          break;
        }
        timers.delete(due[0]);
        now = due[1].at;
        due[1].callback();
      }
      now = end;
    },
    get pending() {
      return timers.size;
    },
  };
};

const nativeDevice = (address, name, major, minor, extra = {}) => ({
  address: address.toLowerCase(),
  name,
  deviceClass: { major, minor, services: [] },
  isBonded: false,
  isConnected: false,
  uuids: [],
  ...extra,
});

// Records native calls so each test decides when, and whether, the adapter answers.
const createHost = (overrides = {}) => {
  const clock = createClock();
  const calls = [];
  const adapter = {
    name: "TV",
    address: "02:00:00:00:00:24",
    powered: true,
    visible: false,
    getKnownDevices(done, failed) {
      calls.push({ name: "getKnownDevices", done, failed });
    },
    discoverDevices(callbacks, failed) {
      calls.push({ name: "discoverDevices", callbacks, failed });
    },
    stopDiscovery(done) {
      calls.push({ name: "stopDiscovery" });
      done?.();
    },
    createBonding(address, done, failed) {
      calls.push({ name: "createBonding", address, done, failed });
    },
    destroyBonding(address, done, failed) {
      calls.push({ name: "destroyBonding", address, done, failed });
    },
    setPowered(on, done, failed) {
      calls.push({ name: "setPowered", on, done, failed });
    },
    ...overrides,
  };
  const host = {
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    tizen: { bluetooth: { getDefaultAdapter: () => adapter } },
  };
  const last = (name) => calls.filter((call) => call.name === name).pop();
  return { host, adapter, clock, calls, last, platform: createBluetoothPlatform(host) };
};

test("device kinds follow the class of device, with controller names taking priority", () => {
  const cases = [
    [{ major: 5, minor: 2, name: "Xbox Wireless Controller" }, "controller"],
    [{ major: 5, minor: 1, name: "Joystick" }, "controller"],
    // GameSir reports an uncategorized peripheral while it is discoverable.
    [{ major: 5, minor: 0, name: "GameSir-G7 Pro 8K" }, "controller"],
    [{ major: 0, minor: 0, name: "8BitDo Ultimate" }, "controller"],
    [{ major: 1, minor: 0, name: "Joy-Con (L)" }, "controller"],
    [{ major: 5, minor: 0x10, name: "Keys" }, "keyboard"],
    [{ major: 5, minor: 0x30, name: "Combo" }, "keyboard"],
    [{ major: 5, minor: 0x20, name: "Pointer" }, "mouse"],
    [{ major: 5, minor: 0, name: "Remote" }, "other"],
    [{ major: 1, minor: 3, name: "Laptop" }, "computer"],
    [{ major: 2, minor: 3, name: "Pixel" }, "phone"],
    [{ major: 4, minor: 5, name: "Echo Dot-4HK" }, "audio"],
    [{ major: 4, minor: 15, name: "Living room" }, "tv"],
    [{ major: 4, minor: 5, name: "[TV] Bedroom" }, "tv"],
    [{ major: 31, minor: 0, name: "" }, "other"],
    [{}, "other"],
  ];
  for (const [reading, kind] of cases) {
    assert.equal(classifyBluetoothDevice(reading), kind, JSON.stringify(reading));
  }
});

test("addresses normalize to upper-case colon form and unnamed devices are recognized", () => {
  assert.equal(normalizeBluetoothAddress("02-00-00-00-b7-01"), XBOX);
  assert.equal(normalizeBluetoothAddress(" 02:00:00:00:b7:01 "), XBOX);
  for (const value of ["02:00:00:00:B7", "02:00:00:00:B7:0G", "", null, 7]) {
    assert.equal(normalizeBluetoothAddress(value), undefined, String(value));
  }
  assert.equal(isUnnamedBluetoothDevice({ address: UNNAMED, name: UNNAMED }), true);
  assert.equal(isUnnamedBluetoothDevice({ address: UNNAMED, name: "02-00-00-00-b7-21" }), true);
  assert.equal(isUnnamedBluetoothDevice({ address: UNNAMED, name: " " }), true);
  assert.equal(isUnnamedBluetoothDevice({ address: GAMESIR, name: "GameSir-G7 Pro 8K" }), false);
});

test("paired devices keep a stable order by kind and name; found devices keep scan order with named ones first", () => {
  const device = (name, kind, connected = false, address = name) => ({ address, name, kind, connected, paired: true });
  const paired = [
    device("Echo", "audio", true),
    device("DualSense", "controller"),
    device("Keys", "keyboard"),
    device("Xbox", "controller", true),
  ];
  assert.deepEqual(
    sortPairedDevices(paired).map((item) => item.name),
    ["DualSense", "Xbox", "Keys", "Echo"],
  );
  // A controller connecting between polls must not move the row the D-pad is on.
  assert.deepEqual(
    sortPairedDevices(paired.map((item) => ({ ...item, connected: !item.connected }))).map((item) => item.name),
    ["DualSense", "Xbox", "Keys", "Echo"],
  );
  assert.deepEqual(
    paired.map((item) => item.name),
    ["Echo", "DualSense", "Keys", "Xbox"],
    "input is not reordered",
  );
  const found = [
    device(UNNAMED, "other", false, UNNAMED),
    device("Speaker", "audio", false, "A"),
    device("GameSir", "controller", false, GAMESIR),
  ];
  assert.deepEqual(
    sortFoundDevices(found).map((item) => item.name),
    ["Speaker", "GameSir", UNNAMED],
  );
});

test("a missing API or privilege reports Bluetooth as unavailable and every call settles", async () => {
  const denied = {
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    tizen: {
      bluetooth: {
        getDefaultAdapter() {
          throw new Error("SecurityError");
        },
      },
    },
  };
  for (const host of [{ setTimeout: () => 0, clearTimeout: () => undefined }, { ...denied, tizen: null }, denied]) {
    const platform = createBluetoothPlatform(host);
    assert.equal(platform.state(), "unavailable");
    assert.deepEqual(await platform.listPaired(), { ok: false, reason: "unavailable" });
    assert.deepEqual(await platform.pair(XBOX), { ok: false, reason: "unavailable" });
    assert.deepEqual(await platform.unpair(XBOX), { ok: false, reason: "unavailable" });
    assert.deepEqual(await platform.setPowered(true), { ok: false, reason: "unavailable" });
    const updates = [];
    platform.startScan((update) => updates.push(update));
    assert.deepEqual(updates.pop(), { scanning: false, failed: "unavailable", devices: [] });
  }
});

test("the adapter's power state and the paired list are read with both connection flag names", async () => {
  const { platform, adapter, last } = createHost();
  assert.equal(platform.state(), "on");
  adapter.powered = false;
  assert.equal(platform.state(), "off");
  adapter.powered = true;
  const listing = platform.listPaired();
  last("getKnownDevices").done([
    nativeDevice(XBOX, "Xbox Wireless Controller", 5, 2, { isBonded: true, isConnected: true }),
    nativeDevice("02:00:00:00:B7:02", "DualSense Wireless Controller", 5, 2, { isBonded: true, isConnected: false }),
    nativeDevice("02:00:00:00:B7:03", "Echo Dot-4HK", 4, 5, { isBonded: true, isACLConnected: true }),
    nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 0),
    { address: "not an address", name: "Broken", isBonded: true },
    null,
  ]);
  assert.deepEqual(await listing, {
    ok: true,
    devices: [
      { address: XBOX, name: "Xbox Wireless Controller", kind: "controller", paired: true, connected: true },
      {
        address: "02:00:00:00:B7:02",
        name: "DualSense Wireless Controller",
        kind: "controller",
        paired: true,
        connected: false,
      },
      { address: "02:00:00:00:B7:03", name: "Echo Dot-4HK", kind: "audio", paired: true, connected: true },
    ],
  });
});

test("native errors, synchronous throws and silent callbacks all resolve as failures", async () => {
  const throwing = createHost({
    getKnownDevices() {
      throw new Error("InvalidStateError");
    },
    setPowered: undefined,
  });
  assert.deepEqual(await throwing.platform.listPaired(), { ok: false, reason: "failed" });
  assert.deepEqual(await throwing.platform.setPowered(true), { ok: false, reason: "failed" });

  const { platform, clock, last, adapter } = createHost();
  const removal = platform.unpair(XBOX);
  last("destroyBonding").failed(new Error("NotFoundError"));
  assert.deepEqual(await removal, { ok: false, reason: "failed" });

  adapter.powered = false;
  const power = platform.setPowered(true);
  assert.equal(last("setPowered").on, true);
  last("setPowered").failed(new Error("ServiceNotAvailableError"));
  assert.deepEqual(await power, { ok: false, reason: "off" });
  adapter.powered = true;

  const listing = platform.listPaired();
  clock.advance(9999);
  let settled = false;
  void listing.then(() => {
    settled = true;
  });
  await Promise.resolve();
  assert.equal(settled, false);
  clock.advance(1);
  assert.deepEqual(await listing, { ok: false, reason: "timeout" });
  last("getKnownDevices").done([]);
  assert.equal(clock.pending, 0, "a late answer starts nothing");

  const pairing = platform.pair(GAMESIR);
  clock.advance(39_999);
  last("createBonding").failed(new Error("late"));
  assert.deepEqual(await pairing, { ok: false, reason: "failed" }, "the first answer wins");
  const silent = platform.pair(GAMESIR);
  clock.advance(40_000);
  assert.deepEqual(await silent, { ok: false, reason: "timeout" });
});

test("pairing stops a running scan and returns the bonded device; unpairing succeeds", async () => {
  const { platform, last, calls } = createHost();
  const updates = [];
  platform.startScan((update) => updates.push(update));
  const pairing = platform.pair(GAMESIR);
  assert.ok(calls.some((call) => call.name === "stopDiscovery"));
  assert.equal(updates.pop().scanning, false);
  await Promise.resolve();
  assert.equal(last("createBonding").address, GAMESIR);
  last("createBonding").done(nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 2, { isBonded: true, isConnected: true }));
  assert.deepEqual(await pairing, {
    ok: true,
    device: { address: GAMESIR, name: "GameSir-G7 Pro 8K", kind: "controller", paired: true, connected: true },
  });
  const removal = platform.unpair(GAMESIR);
  last("destroyBonding").done();
  assert.deepEqual(await removal, { ok: true });
});

test("a scan reports found and lost devices, restarts native discovery and ends after its window", () => {
  const { platform, clock, calls, last } = createHost();
  const updates = [];
  platform.startScan((update) => updates.push(update));
  assert.deepEqual(updates.shift(), { scanning: true, devices: [] });
  const discovery = last("discoverDevices").callbacks;
  discovery.onstarted();
  discovery.ondevicefound(nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 0));
  discovery.ondevicefound(nativeDevice(UNNAMED, UNNAMED, 0, 0));
  discovery.ondevicefound({ address: "bad" });
  assert.deepEqual(
    updates.pop().devices.map((device) => [device.address, device.kind]),
    [
      [GAMESIR, "controller"],
      [UNNAMED, "other"],
    ],
  );
  discovery.ondevicedisappeared(UNNAMED.toLowerCase());
  assert.deepEqual(
    updates.pop().devices.map((device) => device.address),
    [GAMESIR],
  );
  discovery.onfinished([nativeDevice(XBOX, "Xbox Wireless Controller", 5, 2, { isBonded: true })]);
  clock.advance(0);
  assert.equal(calls.filter((call) => call.name === "discoverDevices").length, 2, "discovery restarts");
  clock.advance(20_000);
  const final = updates.pop();
  assert.equal(final.scanning, false);
  assert.equal(final.failed, undefined);
  assert.deepEqual(
    final.devices.map((device) => [device.address, device.paired]),
    [
      [GAMESIR, false],
      [XBOX, true],
    ],
  );
  assert.ok(calls.some((call) => call.name === "stopDiscovery"));
  const count = updates.length;
  discovery.ondevicefound(nativeDevice(UNNAMED, UNNAMED, 0, 0));
  platform.stopScan();
  assert.equal(updates.length, count, "a finished scan stays quiet");
  assert.equal(clock.pending, 0);
});

test("a scan that fails before finding anything reports why; stopping early ends it quietly", () => {
  const failing = createHost();
  const updates = [];
  failing.platform.startScan((update) => updates.push(update));
  failing.adapter.powered = false;
  failing.last("discoverDevices").failed(new Error("ServiceNotAvailableError"));
  assert.deepEqual(updates.pop(), { scanning: false, failed: "off", devices: [] });

  const throwing = createHost({
    discoverDevices() {
      throw new Error("InvalidStateError");
    },
  });
  throwing.platform.startScan((update) => updates.push(update));
  assert.deepEqual(updates.pop(), { scanning: false, failed: "failed", devices: [] });

  const stopped = createHost();
  stopped.platform.startScan((update) => updates.push(update));
  stopped.platform.stopScan();
  assert.deepEqual(updates.pop(), { scanning: false, devices: [] });
  assert.equal(stopped.clock.pending, 0);
});

// Lets chained promise callbacks run.
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("bonding waits for discovery to stop, or for the stop timeout when the adapter stays silent", async () => {
  let stopped;
  const { platform, clock, calls, last } = createHost({
    stopDiscovery(done) {
      stopped = done;
    },
  });
  const bondings = () => calls.filter((call) => call.name === "createBonding").length;
  platform.startScan(() => undefined);
  const pairing = platform.pair(GAMESIR);
  await settle();
  assert.equal(bondings(), 0, "no bonding while discovery is still running");
  stopped();
  await settle();
  assert.equal(bondings(), 1);
  last("createBonding").failed(new Error("Canceled"));
  assert.deepEqual(await pairing, { ok: false, reason: "failed" });

  platform.startScan(() => undefined);
  const silent = platform.pair(GAMESIR);
  clock.advance(1999);
  await settle();
  assert.equal(bondings(), 1);
  clock.advance(1);
  await settle();
  assert.equal(bondings(), 2);
  last("createBonding").done(nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 0, { isBonded: true }));
  assert.equal((await silent).ok, true);
});

test("names that only repeat the address read as the address, in its normal form", () => {
  for (const name of ["02-00-00-00-b7-21", "02:00:00:00:b7:21", "  ", "", undefined]) {
    assert.equal(readBluetoothDevice(nativeDevice(UNNAMED, name, 0, 0)).name, UNNAMED, String(name));
  }
  assert.equal(readBluetoothDevice(nativeDevice(GAMESIR, "  GameSir-G7 Pro 8K ", 5, 0)).name, "GameSir-G7 Pro 8K");
});

test("native calls use the address as the adapter spelled it", async () => {
  const { platform, last } = createHost();
  const listing = platform.listPaired();
  last("getKnownDevices").done([nativeDevice(XBOX, "Xbox Wireless Controller", 5, 2, { isBonded: true })]);
  assert.equal((await listing).devices[0].address, XBOX);
  const removal = platform.unpair(XBOX);
  assert.equal(last("destroyBonding").address, XBOX.toLowerCase());
  last("destroyBonding").done();
  assert.deepEqual(await removal, { ok: true });

  platform.startScan(() => undefined);
  last("discoverDevices").callbacks.ondevicefound(nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 0));
  const pairing = platform.pair(GAMESIR);
  await settle();
  assert.equal(last("createBonding").address, GAMESIR.toLowerCase());
  last("createBonding").done(nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 0, { isBonded: true }));
  assert.equal((await pairing).device.address, GAMESIR);
});

test("a bond reported without a readable device still counts as paired", async () => {
  const { platform, last } = createHost();
  const pairing = platform.pair(GAMESIR);
  last("createBonding").done(undefined);
  assert.deepEqual(await pairing, {
    ok: true,
    device: { address: GAMESIR, name: GAMESIR, kind: "other", paired: true, connected: false },
  });
});

test("a refused discovery restart is retried within the window instead of ending the scan", () => {
  const { platform, clock, calls, last, adapter } = createHost();
  const updates = [];
  platform.startScan((update) => updates.push(update));
  last("discoverDevices").callbacks.onfinished([]);
  clock.advance(0);
  const discoveries = () => calls.filter((call) => call.name === "discoverDevices").length;
  assert.equal(discoveries(), 2);
  last("discoverDevices").failed(new Error("InvalidStateError"));
  assert.equal(updates.at(-1).scanning, true, "the search goes on");
  clock.advance(999);
  assert.equal(discoveries(), 2);
  clock.advance(1);
  assert.equal(discoveries(), 3);
  last("discoverDevices").callbacks.ondevicefound(nativeDevice(GAMESIR, "GameSir-G7 Pro 8K", 5, 0));
  assert.deepEqual(
    updates.at(-1).devices.map((device) => device.address),
    [GAMESIR],
  );

  // Bluetooth turned off during a retry ends the search.
  adapter.powered = false;
  last("discoverDevices").failed(new Error("ServiceNotAvailableError"));
  assert.deepEqual(
    [updates.at(-1).scanning, updates.at(-1).failed],
    [false, undefined],
    "devices found before the error still count",
  );
  assert.equal(clock.pending, 0);
});
