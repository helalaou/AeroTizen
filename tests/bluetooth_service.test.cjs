const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { createBluetoothService } = loadTypeScript("launcher/src/services/createBluetoothService.ts");

const XBOX = "02:00:00:00:B7:01";
const DUALSENSE = "02:00:00:00:B7:02";
const GAMESIR = "02:00:00:00:B7:10";
const UNNAMED = "02:00:00:00:B7:21";

const device = (address, name, kind, { paired = false, connected = false } = {}) =>
  Object.freeze({ address, name, kind, paired, connected });

// Each native request waits for the test to answer it.
const createPlatform = () => {
  const pending = { listPaired: [], pair: [], unpair: [], setPowered: [] };
  const request = (name, value) =>
    new Promise((resolve) => {
      pending[name].push({ value, resolve });
    });
  const platform = {
    adapter: "on",
    scans: [],
    stops: 0,
    state: () => platform.adapter,
    listPaired: () => request("listPaired"),
    pair: (address) => request("pair", address),
    unpair: (address) => request("unpair", address),
    setPowered: (on) => request("setPowered", on),
    startScan(onUpdate) {
      platform.scans.push(onUpdate);
    },
    stopScan() {
      platform.stops++;
      const scan = platform.scans.pop();
      scan?.({ devices: [], scanning: false });
    },
  };
  const answer = async (name, result) => {
    pending[name].shift().resolve(result);
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { platform, pending, answer };
};

const createTimers = () => {
  const intervals = new Map();
  let nextId = 1;
  return {
    setInterval(callback, delay) {
      intervals.set(nextId, { callback, delay });
      return nextId++;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    tick() {
      [...intervals.values()].forEach((interval) => interval.callback());
    },
    intervals,
  };
};

const createEvents = () => {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name, listener) {
      if (listeners.get(name) === listener) {
        listeners.delete(name);
      }
    },
    dispatch: (name) => listeners.get(name)?.({ type: name }),
    listeners,
  };
};

const harness = () => {
  const native = createPlatform();
  const timers = createTimers();
  const events = createEvents();
  const service = createBluetoothService({ platform: native.platform, timers, events });
  return { ...native, timers, events, service };
};

const PAIRED = [
  device(DUALSENSE, "DualSense Wireless Controller", "controller", { paired: true }),
  device("02:00:00:00:B7:03", "Echo Dot-4HK", "audio", { paired: true, connected: true }),
  device(XBOX, "Xbox Wireless Controller", "controller", { paired: true, connected: true }),
];

test("watching lists paired devices, polls every three seconds and follows gamepad events until stopped", async () => {
  const h = harness();
  assert.equal(h.service.getSnapshot().pairedLoaded, false);
  assert.equal(h.pending.listPaired.length, 0, "nothing is read before the page opens");
  const stop = h.service.watch();
  assert.equal(h.timers.intervals.size, 1);
  assert.equal([...h.timers.intervals.values()][0].delay, 3000);
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  const first = h.service.getSnapshot();
  assert.equal(first.pairedLoaded, true);
  assert.deepEqual(
    first.paired.map((item) => item.name),
    ["DualSense Wireless Controller", "Xbox Wireless Controller", "Echo Dot-4HK"],
  );

  h.timers.tick();
  assert.equal(h.pending.listPaired.length, 1);
  h.timers.tick();
  assert.equal(h.pending.listPaired.length, 1, "one list request at a time");
  await h.answer("listPaired", { ok: true, devices: [...PAIRED].reverse() });
  assert.equal(h.service.getSnapshot(), first, "an unchanged list keeps the snapshot");

  h.events.dispatch("gamepadconnected");
  await h.answer("listPaired", {
    ok: true,
    devices: PAIRED.map((item) => (item.address === DUALSENSE ? { ...item, connected: true } : item)),
  });
  assert.equal(h.service.getSnapshot().paired.find((item) => item.address === DUALSENSE).connected, true);

  stop();
  stop();
  assert.equal(h.timers.intervals.size, 0);
  assert.equal(h.events.listeners.size, 0);
  assert.equal(h.platform.stops, 1, "leaving the page ends any scan");
});

test("a list read before a pairing finished does not hide the new device", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  h.service.scan();
  h.platform.scans[0]({ scanning: true, devices: [device(GAMESIR, "GameSir-G7 Pro 8K", "controller")] });
  const pairing = h.service.pair(GAMESIR);
  // A poll starts while bonding runs, and answers only after it.
  h.timers.tick();
  await h.answer("pair", {
    ok: true,
    device: device(GAMESIR, "GameSir-G7 Pro 8K", "controller", { paired: true }),
  });
  assert.equal(await pairing, true);
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  assert.ok(
    h.service.getSnapshot().paired.some((item) => item.address === GAMESIR),
    "the stale list is dropped",
  );
  assert.equal(h.pending.listPaired.length, 1, "and read again");
  await h.answer("listPaired", {
    ok: true,
    devices: [...PAIRED, device(GAMESIR, "GameSir-G7 Pro 8K", "controller", { paired: true })],
  });
  assert.equal(h.service.getSnapshot().paired.length, 4);
});

test("a list read before an unpairing finished does not bring the device back", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  h.timers.tick();
  const removal = h.service.unpair(XBOX);
  await h.answer("unpair", { ok: true });
  assert.equal(await removal, true);
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  assert.ok(!h.service.getSnapshot().paired.some((item) => item.address === XBOX));
  await h.answer("listPaired", { ok: true, devices: PAIRED.filter((item) => item.address !== XBOX) });
  assert.equal(h.service.getSnapshot().paired.length, 2);
});

test("searching again cannot interrupt a pairing in progress", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: [] });
  h.service.scan();
  h.platform.scans[0]({ scanning: false, devices: [device(GAMESIR, "GameSir-G7 Pro 8K", "controller")] });
  const pairing = h.service.pair(GAMESIR);
  h.service.scan();
  assert.equal(h.platform.scans.length, 1, "no new scan");
  assert.deepEqual(h.service.getSnapshot().pairing, { address: GAMESIR, status: "busy" });
  assert.equal(h.service.getSnapshot().found.length, 1);
  await h.answer("pair", { ok: false, reason: "timeout" });
  assert.equal(await pairing, false);
});

test("leaving the page clears the search and ignores its late reports; a pairing in progress carries on", async () => {
  const h = harness();
  const stop = h.service.watch();
  await h.answer("listPaired", { ok: true, devices: [] });
  h.service.scan();
  const report = h.platform.scans[0];
  report({ scanning: true, devices: [device(GAMESIR, "GameSir-G7 Pro 8K", "controller")] });
  void h.service.pair(GAMESIR);
  stop();
  const left = h.service.getSnapshot();
  assert.equal(left.scan, "idle");
  assert.deepEqual(left.found, []);
  assert.deepEqual(left.pairing, { address: GAMESIR, status: "busy" });
  report({ scanning: true, devices: [device(UNNAMED, UNNAMED, "other")] });
  assert.equal(h.service.getSnapshot(), left, "a scan the page left stays quiet");

  await h.answer("pair", { ok: false, reason: "failed" });
  h.service.watch();
  h.service.watch()();
  assert.equal(h.service.getSnapshot().pairing.status, "failed");
});

test("a scan that a new one replaced cannot overwrite its results", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: [] });
  h.service.scan();
  const first = h.platform.scans[0];
  first({ scanning: false, devices: [] });
  h.service.scan();
  h.platform.scans[1]({ scanning: true, devices: [device(GAMESIR, "GameSir-G7 Pro 8K", "controller")] });
  first({ scanning: false, devices: [], failed: "failed" });
  assert.equal(h.service.getSnapshot().scan, "scanning");
  assert.equal(h.service.getSnapshot().found.length, 1);
});

test("a bond answered with only the address keeps the name and kind the scan found", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: [] });
  h.service.scan();
  h.platform.scans[0]({ scanning: true, devices: [device(GAMESIR, "GameSir-G7 Pro 8K", "controller")] });
  const pairing = h.service.pair(GAMESIR);
  await h.answer("pair", { ok: true, device: device(GAMESIR, GAMESIR, "other", { paired: true }) });
  assert.equal(await pairing, true);
  const [paired] = h.service.getSnapshot().paired;
  assert.deepEqual([paired.name, paired.kind], ["GameSir-G7 Pro 8K", "controller"]);
});

test("several watchers share one poll and Bluetooth turned off elsewhere is noticed", async () => {
  const h = harness();
  const stopA = h.service.watch();
  const stopB = h.service.watch();
  assert.equal(h.timers.intervals.size, 1);
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  stopA();
  assert.equal(h.timers.intervals.size, 1);
  h.platform.adapter = "off";
  h.timers.tick();
  assert.equal(h.service.getSnapshot().adapter, "off");
  assert.equal(h.pending.listPaired.length, 0);
  stopB();
  assert.equal(h.timers.intervals.size, 0);
});

test("turning on reports failure and refreshes the adapter state on success", async () => {
  const h = harness();
  h.platform.adapter = "off";
  h.service.watch();
  assert.equal(h.service.getSnapshot().adapter, "off");
  h.service.turnOn();
  h.service.turnOn();
  assert.equal(h.pending.setPowered.length, 1);
  assert.equal(h.service.getSnapshot().power, "busy");
  await h.answer("setPowered", { ok: false, reason: "failed" });
  assert.equal(h.service.getSnapshot().power, "failed");
  h.service.turnOn();
  h.platform.adapter = "on";
  await h.answer("setPowered", { ok: true });
  assert.equal(h.service.getSnapshot().adapter, "on");
  assert.equal(h.service.getSnapshot().power, "idle");
  assert.equal(h.pending.listPaired.length, 1);
});

test("a scan lists only unpaired devices and pairing moves the device into the paired list", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  h.service.scan();
  h.service.scan();
  assert.equal(h.platform.scans.length, 1, "a running scan is not restarted");
  const report = h.platform.scans[0];
  report({
    scanning: true,
    devices: [
      device(UNNAMED, UNNAMED, "other"),
      device(XBOX, "Xbox Wireless Controller", "controller", { paired: true }),
      device(GAMESIR, "GameSir-G7 Pro 8K", "controller"),
    ],
  });
  assert.equal(h.service.getSnapshot().scan, "scanning");
  assert.deepEqual(
    h.service.getSnapshot().found.map((item) => item.address),
    [GAMESIR, UNNAMED],
  );

  const pairing = h.service.pair(GAMESIR);
  assert.deepEqual(h.service.getSnapshot().pairing, { address: GAMESIR, status: "busy" });
  assert.equal(await h.service.pair(UNNAMED), false, "one pairing at a time");
  await h.answer("pair", {
    ok: true,
    device: device(GAMESIR, "GameSir-G7 Pro 8K", "controller", { paired: true, connected: true }),
  });
  assert.equal(await pairing, true);
  const paired = h.service.getSnapshot();
  assert.equal(paired.pairing, null);
  assert.deepEqual(
    paired.found.map((item) => item.address),
    [UNNAMED],
  );
  assert.deepEqual(
    paired.paired.map((item) => item.address),
    [DUALSENSE, GAMESIR, XBOX, "02:00:00:00:B7:03"],
  );

  report({ scanning: false, devices: [], failed: "failed" });
  assert.equal(h.service.getSnapshot().scan, "failed");
});

test("a failed pairing is kept for retry until the next search", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: [] });
  h.service.scan();
  h.platform.scans[0]({ scanning: false, devices: [device(GAMESIR, "GameSir-G7 Pro 8K", "controller")] });
  const pairing = h.service.pair(GAMESIR);
  await h.answer("pair", { ok: false, reason: "timeout" });
  assert.equal(await pairing, false);
  assert.deepEqual(h.service.getSnapshot().pairing, { address: GAMESIR, status: "failed", failure: "timeout" });
  assert.equal(h.service.getSnapshot().found.length, 1);
  h.service.scan();
  assert.equal(h.service.getSnapshot().pairing, null);
  assert.deepEqual(h.service.getSnapshot().found, []);
});

test("unpairing removes the device on success and reports a failure otherwise", async () => {
  const h = harness();
  h.service.watch();
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  const failed = h.service.unpair(XBOX);
  await h.answer("unpair", { ok: false, reason: "failed" });
  assert.equal(await failed, false);
  assert.deepEqual(h.service.getSnapshot().removing, { address: XBOX, status: "failed", failure: "failed" });
  assert.equal(h.service.getSnapshot().paired.length, 3);

  const removal = h.service.unpair(XBOX);
  assert.equal(h.service.getSnapshot().removing.status, "busy");
  await h.answer("unpair", { ok: true });
  assert.equal(await removal, true);
  assert.equal(h.service.getSnapshot().removing, null);
  assert.ok(!h.service.getSnapshot().paired.some((item) => item.address === XBOX));
});

test("disposal stops polling and ignores late answers", async () => {
  const h = harness();
  h.service.watch();
  const before = h.service.getSnapshot();
  h.service.dispose();
  assert.equal(h.timers.intervals.size, 0);
  await h.answer("listPaired", { ok: true, devices: PAIRED });
  assert.equal(h.service.getSnapshot(), before);
  const stop = h.service.watch();
  assert.equal(h.timers.intervals.size, 0);
  assert.doesNotThrow(stop);
});
